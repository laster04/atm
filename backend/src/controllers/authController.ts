import { Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Prisma } from '@prisma/client';
import prisma from '../config/database.js';
import emailService from '../services/emailService.js';
import { isLocale, localeOf, type Locale } from '../i18n/index.js';
import { normalizeEmail } from '../utils/email.js';
import { clientIp } from '../utils/clientIp.js';
import { isAcceptablePassword, WEAK_PASSWORD } from '../utils/password.js';
import { createLimiter } from '../services/rateLimit.js';
import { getManagedCounts } from '../services/access.js';
import { auditSnapshot, recordAudit } from '../services/audit/record.js';
import { googleClientId, verifyGoogleCredential } from '../services/googleAuth.js';
import {
  AuthRequest,
  RegisterRequest,
  LoginRequest,
  UpdateProfileRequest,
  CreateUserRequest,
  UpdateUserRequest,
  GetUsersQuery,
  UserFilters,
  Role,
} from '../types/index.js';

// ------------------------------------------------------------------- limits

const MINUTE = 60_000;

/**
 * Wrong passwords. The narrow limit is per visitor and account, so a stranger
 * guessing does not keep the owner out. The other two stop one visitor trying
 * many accounts, and many visitors trying one.
 */
const loginByVisitor = createLimiter(10, 15 * MINUTE);
const loginByAddress = createLimiter(50, 15 * MINUTE);
const loginByAccount = createLimiter(200, 60 * MINUTE);

/** Mail anyone can have sent: activation and password reset. */
const mailByAccount = createLimiter(5, 60 * MINUTE);
const mailByAddress = createLimiter(30, 60 * MINUTE);

/** For tests: forget every try. */
export const resetAuthLimits = (): void =>
  [loginByVisitor, loginByAddress, loginByAccount, mailByAccount, mailByAddress].forEach((limiter) => limiter.reset());

const tooMany = (minutes: number) => ({
  error: `Too many attempts. Please try again in ${minutes} minutes.`,
  code: 'TOO_MANY_ATTEMPTS',
  minutes,
});

const signToken = (user: { id: string; sessionVersion: number }): string =>
  jwt.sign({ userId: user.id, v: user.sessionVersion }, process.env.JWT_SECRET!, { expiresIn: '7d' });

/** What setting a new password writes: the hash, and an end to earlier sign-ins. */
const newPassword = async (password: string) => ({
  password: await bcrypt.hash(password, 10),
  sessionVersion: { increment: 1 },
});

/**
 * Signs the user in: the JWT plus the user payload every sign-in answers with.
 * Shared by login and by accepting an invitation, which signs the invitee in.
 */
export const startSession = async (userId: string) => {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { lastLoggedInAt: new Date() },
  });
  const token = signToken(user);
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      locale: user.locale,
      onboardingCompletedAt: user.onboardingCompletedAt,
      teamTourCompletedAt: user.teamTourCompletedAt,
      updatesSeenAt: user.updatesSeenAt,
      manages: await getManagedCounts(user.id),
    },
    token,
  };
};

const generateActivationToken = (): string => {
  return crypto.randomBytes(32).toString('hex');
};

/**
 * Where to send a new user once they have activated: a page inside the app
 * that sent them to sign up (a season application). Anything else is dropped.
 */
export const safeNextPath = (value: unknown): string | null =>
  typeof value === 'string' && value.length <= 300 && /^\/(?![/\\])[^\s]*$/.test(value) ? value : null;

const getActivationTokenExpiry = (): Date => {
  const expiry = new Date();
  expiry.setHours(expiry.getHours() + 24); // 24 hours
  return expiry;
};

export const register = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { email: rawEmail, password, name } = req.body as RegisterRequest;
    const next = safeNextPath((req.body as RegisterRequest).next);
    // The language the form was filled in; later mail follows it.
    const locale = localeOf((req.body as RegisterRequest).locale);

    if (!rawEmail || !password || !name) {
      res.status(400).json({ error: 'Email, password, and name are required' });
      return;
    }
    if (!isAcceptablePassword(password)) {
      res.status(400).json(WEAK_PASSWORD);
      return;
    }
    if (!mailByAddress.take(clientIp(req))) {
      res.status(429).json(tooMany(mailByAddress.minutes));
      return;
    }

    const email = normalizeEmail(rawEmail);

    // Self-registration never grants privileges: what a new account can manage
    // follows from the leagues, teams and series it goes on to own or be invited
    // to. TODO: the planned "what do you want to do?" step on the registration
    // form should shape onboarding, not the role.
    const role: Role = 'USER';

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      res.status(400).json({ error: 'Email already registered' });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const activationToken = generateActivationToken();

    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        name,
        role,
        locale,
        emailVerified: false,
        activationToken,
        activationTokenExpiresAt: getActivationTokenExpiry(),
      },
      select: { id: true, email: true, name: true, role: true, emailVerified: true, onboardingCompletedAt: true, teamTourCompletedAt: true }
    });

    // Send activation email (don't wait for it to complete)
    emailService.sendActivationEmail(email, name, activationToken, next, locale).catch((err) => {
      console.error('Failed to send activation email:', err);
    });

    res.status(201).json({
      message: 'Registration successful. Please check your email to activate your account.',
      user,
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
};

export const login = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { email: rawEmail, password } = req.body as LoginRequest;

    if (!rawEmail || !password) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    const email = normalizeEmail(rawEmail);

    // Counted before the password is checked, so tries sent all at once cannot
    // slip past; a right password takes its own back.
    const address = clientIp(req);
    const visitor = `${address} ${email}`;
    for (const [limiter, key] of [[loginByVisitor, visitor], [loginByAddress, address], [loginByAccount, email]] as const) {
      if (!limiter.take(key)) {
        res.status(429).json(tooMany(limiter.minutes));
        return;
      }
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }
    loginByVisitor.forget(visitor);
    loginByAddress.giveBack(address);
    loginByAccount.giveBack(email);

    if (!user.emailVerified) {
      res.status(403).json({ error: 'Please verify your email before logging in' });
      return;
    }

    if (!user.active) {
      res.status(403).json({ error: 'Your account has been deactivated' });
      return;
    }

    res.json(await startSession(user.id));
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
};

/** The hash of a password nobody has been told; "forgot password" replaces it. */
const unknownPassword = (): Promise<string> => bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);

/** Tells the app whether to offer "Continue with Google", and for which client id. */
export const getGoogleConfig = (_req: AuthRequest, res: Response): void => {
  res.json({ clientId: googleClientId() });
};

/**
 * Signs in, or signs up, with a Google ID token. Google has verified the
 * address, so a new account needs no activation mail, and an existing one with
 * the same address is linked to the Google account (and counts as activated).
 *
 * An account nobody activated may have been registered by someone else with
 * this person's address. Its password goes, or whoever chose it could sign in
 * next to the owner.
 */
export const googleSignIn = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { credential } = req.body ?? {};
    if (typeof credential !== 'string' || !credential) {
      res.status(400).json({ error: 'Google credential is required' });
      return;
    }
    if (!googleClientId()) {
      res.status(404).json({ error: 'Google sign-in is not available' });
      return;
    }

    const identity = await verifyGoogleCredential(credential);
    if (!identity) {
      res.status(401).json({ error: 'Google sign-in failed' });
      return;
    }

    const email = normalizeEmail(identity.email);
    const existing =
      (await prisma.user.findUnique({ where: { googleId: identity.googleId } })) ??
      (await prisma.user.findUnique({ where: { email } }));

    if (existing) {
      if (!existing.active) {
        res.status(403).json({ error: 'Your account has been deactivated' });
        return;
      }
      if (existing.googleId !== identity.googleId || !existing.emailVerified) {
        await prisma.user.update({
          where: { id: existing.id },
          data: {
            googleId: identity.googleId,
            ...(!existing.emailVerified && {
              emailVerified: true,
              emailVerifiedAt: new Date(),
              password: await unknownPassword(),
              sessionVersion: { increment: 1 },
              activationToken: null,
              activationTokenExpiresAt: null,
            }),
          },
        });
      }
      res.json({ ...(await startSession(existing.id)), created: false });
      return;
    }

    const locale = localeOf(req.body?.locale);
    const user = await prisma.user.create({
      data: {
        email,
        // Never told to anyone: the account signs in through Google until the
        // user sets a password of their own through "forgot password".
        password: await unknownPassword(),
        name: identity.name,
        role: 'USER',
        locale,
        googleId: identity.googleId,
        emailVerified: true,
        emailVerifiedAt: new Date(),
      },
    });

    emailService.sendWelcomeEmail(user.email, user.name, locale).catch((err) => {
      console.error('Failed to send welcome email:', err);
    });

    res.status(201).json({ ...(await startSession(user.id)), created: true });
  } catch (error) {
    console.error('Google sign-in error:', error);
    res.status(500).json({ error: 'Google sign-in failed' });
  }
};

export const activateAccount = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { token } = req.params;

    if (!token) {
      res.status(400).json({ error: 'Activation token is required' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { activationToken: token }
    });

    if (!user) {
      res.status(400).json({ error: 'Invalid activation token' });
      return;
    }

    if (user.emailVerified) {
      res.status(400).json({ error: 'Account is already activated' });
      return;
    }

    if (user.activationTokenExpiresAt && user.activationTokenExpiresAt < new Date()) {
      res.status(400).json({ error: 'Activation token has expired. Please request a new one.' });
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerifiedAt: new Date(),
        activationToken: null,
        activationTokenExpiresAt: null,
      }
    });

    // Send welcome email
    emailService.sendWelcomeEmail(user.email, user.name, localeOf(user.locale)).catch((err) => {
      console.error('Failed to send welcome email:', err);
    });

    res.json({ message: 'Account activated successfully. You can now log in.' });
  } catch (error) {
    console.error('Activation error:', error);
    res.status(500).json({ error: 'Account activation failed' });
  }
};

export const resendActivationEmail = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { email: rawEmail } = req.body;
    const next = safeNextPath(req.body?.next);

    if (!rawEmail) {
      res.status(400).json({ error: 'Email is required' });
      return;
    }

    const email = normalizeEmail(rawEmail);

    if (!mailByAddress.take(clientIp(req)) || !mailByAccount.take(`activation ${email}`)) {
      res.status(429).json(tooMany(mailByAccount.minutes));
      return;
    }

    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      // Don't reveal if user exists
      res.json({ message: 'If an account exists with this email, an activation link will be sent.' });
      return;
    }

    if (user.emailVerified) {
      res.status(400).json({ error: 'Account is already activated' });
      return;
    }

    const activationToken = generateActivationToken();

    await prisma.user.update({
      where: { id: user.id },
      data: {
        activationToken,
        activationTokenExpiresAt: getActivationTokenExpiry(),
      }
    });

    await emailService.sendActivationEmail(email, user.name, activationToken, next, localeOf(req.body?.locale, localeOf(user.locale)));

    res.json({ message: 'If an account exists with this email, an activation link will be sent.' });
  } catch (error) {
    console.error('Resend activation error:', error);
    res.status(500).json({ error: 'Failed to resend activation email' });
  }
};

const generatePasswordResetToken = (): string => {
  return crypto.randomBytes(32).toString('hex');
};

const getPasswordResetTokenExpiry = (): Date => {
  const expiry = new Date();
  expiry.setHours(expiry.getHours() + 1); // 1 hour
  return expiry;
};

export const requestPasswordReset = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { email: rawEmail } = req.body;

    if (!rawEmail) {
      res.status(400).json({ error: 'Email is required' });
      return;
    }

    const email = normalizeEmail(rawEmail);

    if (!mailByAddress.take(clientIp(req)) || !mailByAccount.take(`reset ${email}`)) {
      res.status(429).json(tooMany(mailByAccount.minutes));
      return;
    }

    const user = await prisma.user.findUnique({ where: { email } });

    // Always return success to prevent email enumeration
    if (!user) {
      res.json({ message: 'If an account exists with this email, a password reset link will be sent.' });
      return;
    }

    const resetToken = generatePasswordResetToken();

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: resetToken,
        passwordResetTokenExpiresAt: getPasswordResetTokenExpiry(),
      }
    });

    // The language on screen when asking, else the one the account last used.
    await emailService.sendPasswordResetEmail(email, user.name, resetToken, localeOf(req.body?.locale, localeOf(user.locale)));

    res.json({ message: 'If an account exists with this email, a password reset link will be sent.' });
  } catch (error) {
    console.error('Request password reset error:', error);
    res.status(500).json({ error: 'Failed to process password reset request' });
  }
};

export const resetPassword = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    if (!token) {
      res.status(400).json({ error: 'Reset token is required' });
      return;
    }

    if (!password) {
      res.status(400).json({ error: 'New password is required' });
      return;
    }

    if (!isAcceptablePassword(password)) {
      res.status(400).json(WEAK_PASSWORD);
      return;
    }

    const user = await prisma.user.findUnique({
      where: { passwordResetToken: token }
    });

    if (!user) {
      res.status(400).json({ error: 'Invalid or expired reset token' });
      return;
    }

    if (user.passwordResetTokenExpiresAt && user.passwordResetTokenExpiresAt < new Date()) {
      res.status(400).json({ error: 'Reset token has expired. Please request a new one.' });
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(await newPassword(password)),
        passwordResetToken: null,
        passwordResetTokenExpiresAt: null,
      }
    });
    // Tries at the old password no longer stand in the owner's way.
    loginByAccount.forget(user.email);
    loginByVisitor.forget(`${clientIp(req)} ${user.email}`);

    // Send confirmation email
    emailService.sendPasswordChangedEmail(user.email, user.name, localeOf(user.locale)).catch((err) => {
      console.error('Failed to send password changed email:', err);
    });

    res.json({ message: 'Password has been reset successfully. You can now log in with your new password.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Failed to reset password' });
  }
};

export const getMe = async (req: AuthRequest, res: Response): Promise<void> => {
  res.json({ user: { ...req.user!, manages: await getManagedCounts(req.user!.id) } });
};

export const completeOnboarding = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: { onboardingCompletedAt: new Date() },
      select: { id: true, email: true, name: true, role: true, emailDigest: true, locale: true, onboardingCompletedAt: true, teamTourCompletedAt: true }
    });

    res.json({ user: { ...user, manages: await getManagedCounts(user.id) } });
  } catch (error) {
    console.error('Complete onboarding error:', error);
    res.status(500).json({ error: 'Failed to complete onboarding' });
  }
};

/** The user has looked at /updates; everything released so far counts as read. */
export const markUpdatesSeen = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: { updatesSeenAt: new Date() },
      select: { updatesSeenAt: true }
    });
    res.json({ updatesSeenAt: user.updatesSeenAt });
  } catch (error) {
    console.error('Mark updates seen error:', error);
    res.status(500).json({ error: 'Failed to update' });
  }
};

export const completeTeamTour = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: { teamTourCompletedAt: new Date() },
      select: { id: true, email: true, name: true, role: true, emailDigest: true, locale: true, onboardingCompletedAt: true, teamTourCompletedAt: true }
    });

    res.json({ user: { ...user, manages: await getManagedCounts(user.id) } });
  } catch (error) {
    console.error('Complete team tour error:', error);
    res.status(500).json({ error: 'Failed to complete team tour' });
  }
};

export const updateProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, password, currentPassword, emailDigest, locale } = req.body as UpdateProfileRequest & {
      emailDigest?: boolean;
      locale?: string;
    };
    const updateData: Prisma.UserUpdateInput & { locale?: Locale } = {};

    if (name) updateData.name = name;
    if (password) {
      if (!isAcceptablePassword(password)) {
        res.status(400).json(WEAK_PASSWORD);
        return;
      }
      // A phone left signed in must not be enough to take the account over.
      // Accounts made through Google set a password through "forgot password".
      const visitor = `${clientIp(req)} ${req.user!.email}`;
      if (!loginByVisitor.take(visitor)) {
        res.status(429).json(tooMany(loginByVisitor.minutes));
        return;
      }
      const { password: current } = await prisma.user.findUniqueOrThrow({
        where: { id: req.user!.id },
        select: { password: true },
      });
      if (typeof currentPassword !== 'string' || !(await bcrypt.compare(currentPassword, current))) {
        // Not a 401: that would sign the app out.
        res.status(400).json({ error: 'The current password is not right', code: 'WRONG_PASSWORD' });
        return;
      }
      loginByVisitor.forget(visitor);
      Object.assign(updateData, await newPassword(password));
    }
    // Turning the round summary off is a plain false, so it cannot be tested for
    // truthiness the way the others are.
    if (typeof emailDigest === 'boolean') updateData.emailDigest = emailDigest;
    // The app sends the language the user switched to; an unknown one is ignored.
    if (typeof locale === 'string' && isLocale(locale)) updateData.locale = locale;

    const { sessionVersion, ...user } = await prisma.user.update({
      where: { id: req.user!.id },
      data: updateData,
      select: { id: true, email: true, name: true, role: true, emailDigest: true, locale: true, sessionVersion: true }
    });

    res.json({
      user: { ...user, manages: await getManagedCounts(user.id) },
      // The device that changed the password stays signed in.
      ...(password && { token: signToken({ id: user.id, sessionVersion }) }),
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Profile update failed' });
  }
};

/** What the audit trail keeps of an account an admin changed. */
const AUDITED_USER_FIELDS: ('email' | 'name' | 'role' | 'active')[] = ['email', 'name', 'role', 'active'];

export const getUsers = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { role, name, active } = req.query as GetUsersQuery;
    const where: UserFilters = {};

    if (role) {
      where.role = role as UserFilters['role'];
    }
    if (name) {
      where.name = { contains: name, mode: 'insensitive' };
    }
    if (active !== undefined) {
      where.active = active === 'true';
    }

    const users = await prisma.user.findMany({
      where,
      select: { id: true, email: true, name: true, role: true, active: true, emailVerified: true, lastLoggedInAt: true },
      orderBy: { name: 'asc' }
    });

    res.json(users);
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
};

export const createUser = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { email: rawEmail, password, name, role, active, sendActivationEmail } = req.body as CreateUserRequest & { sendActivationEmail?: boolean };

    if (!rawEmail || !password || !name) {
      res.status(400).json({ error: 'Email, password, and name are required' });
      return;
    }
    if (!isAcceptablePassword(password)) {
      res.status(400).json(WEAK_PASSWORD);
      return;
    }

    const email = normalizeEmail(rawEmail);

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      res.status(400).json({ error: 'Email already registered' });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Admin-created users are verified by default, unless sendActivationEmail is true
    const shouldSendActivation = sendActivationEmail === true;
    const activationToken = shouldSendActivation ? generateActivationToken() : null;

    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        name,
        role: role || 'USER',
        active: active ?? true,
        emailVerified: !shouldSendActivation,
        emailVerifiedAt: !shouldSendActivation ? new Date() : null,
        activationToken,
        activationTokenExpiresAt: shouldSendActivation ? getActivationTokenExpiry() : null,
      },
      select: { id: true, email: true, name: true, role: true, active: true, emailVerified: true }
    });
    await recordAudit({
      entityType: 'User',
      entityId: user.id,
      action: 'CREATE',
      after: auditSnapshot(user, AUDITED_USER_FIELDS),
      actorId: req.user!.id,
    });

    if (shouldSendActivation && activationToken) {
      emailService.sendActivationEmail(email, name, activationToken).catch((err) => {
        console.error('Failed to send activation email:', err);
      });
    }

    res.status(201).json(user);
  } catch (error) {
    console.error('Create user error:', error);
    res.status(500).json({ error: 'Failed to create user' });
  }
};

export const updateUser = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { email: rawEmail, password, name, role, active } = req.body as UpdateUserRequest;
    const email = rawEmail ? normalizeEmail(rawEmail) : undefined;

    const existingUser = await prisma.user.findUnique({ where: { id: id } });
    if (!existingUser) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    if (password && !isAcceptablePassword(password)) {
      res.status(400).json(WEAK_PASSWORD);
      return;
    }

    // Check if email is being changed and if it's already taken
    if (email && email !== existingUser.email) {
      const emailTaken = await prisma.user.findUnique({ where: { email } });
      if (emailTaken) {
        res.status(400).json({ error: 'Email already in use' });
        return;
      }
    }

    const updateData: Prisma.UserUpdateInput = {};
    if (email) updateData.email = email;
    if (name) updateData.name = name;
    if (role) updateData.role = role;
    if (typeof active === 'boolean') updateData.active = active;
    if (password) Object.assign(updateData, await newPassword(password));

    const user = await prisma.user.update({
      where: { id: id },
      data: updateData,
      select: { id: true, email: true, name: true, role: true, active: true }
    });
    await recordAudit({
      entityType: 'User',
      entityId: user.id,
      action: 'UPDATE',
      before: auditSnapshot(existingUser, AUDITED_USER_FIELDS),
      // The hash never goes into the trail, only that it changed.
      after: { ...auditSnapshot(user, AUDITED_USER_FIELDS), ...(password && { passwordChanged: true }) },
      actorId: req.user!.id,
    });

    res.json(user);
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({ error: 'Failed to update user' });
  }
};

export const deleteUser = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const userId = id;

    // Prevent self-deletion
    if (req.user!.id === userId) {
      res.status(400).json({ error: 'Cannot delete your own account' });
      return;
    }

    const existingUser = await prisma.user.findUnique({ where: { id: userId } });
    if (!existingUser) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    await prisma.user.delete({ where: { id: userId } });
    await recordAudit({
      entityType: 'User',
      entityId: userId,
      action: 'DELETE',
      before: auditSnapshot(existingUser, AUDITED_USER_FIELDS),
      actorId: req.user!.id,
    });

    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ error: 'Failed to delete user' });
  }
};
