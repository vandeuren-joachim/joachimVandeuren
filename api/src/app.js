import cors from 'cors';
import express from 'express';
import { config } from './config.js';

export const app = express();

app.use(cors({ origin: config.APP_ORIGIN }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' });
});
