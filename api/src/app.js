import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import { errorHandler } from './errors.js';
import authRouter from './routes/auth.js';
import companiesRouter from './routes/companies.js';
import clientsRouter from './routes/clients.js';
import usersRouter from './routes/users.js';
import locationsRouter from './routes/locations.js';
import badgeownersRouter from './routes/badgeowners.js';
import profileRouter from './routes/profile.js';
import scannerRouter from './routes/scanner.js';

export const app = express();

app.use(cors({ origin: config.APP_ORIGIN }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/companies', companiesRouter);
app.use('/api/clients', clientsRouter);
app.use('/api/users', usersRouter);
app.use('/api/locations', locationsRouter);
app.use('/api/badgeowners', badgeownersRouter);
app.use('/api/profile', profileRouter);
app.use('/api/scanner', scannerRouter);

app.use((_request, response) => {
  response.status(404).json({
    error: { code: 'NOT_FOUND', message: 'The requested endpoint does not exist.' }
  });
});
app.use(errorHandler);
