import { configureStore, combineReducers } from '@reduxjs/toolkit';
import {
  persistStore,
  persistReducer,
  FLUSH,
  REHYDRATE,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
} from 'redux-persist';
// The library's ES build: the CommonJS one hands Vite 8 the module itself, not
// its storage.
import storage from 'redux-persist/es/storage';

import playersReducer from './slices/playersSlice';
import gamesReducer from './slices/gamesSlice';

const rootReducer = combineReducers({
  players: playersReducer,
  games: gamesReducer,
});

const persistConfig = {
  key: 'root',
  version: 3,
  storage,
  whitelist: ['players', 'games'],
};

const persistedReducer = persistReducer(persistConfig, rootReducer);

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }),
});

export const persistor = persistStore(store);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
