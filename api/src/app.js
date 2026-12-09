import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import { ApiError, errorHandler } from './errors.js';
import authRouter from './routes/auth.js';
import companiesRouter from './routes/companies.js';
import clientsRouter from './routes/clients.js';
import usersRouter from './routes/users.js';
import locationsRouter from './routes/locations.js';
import badgeownersRouter from './routes/badgeowners.js';
import profileRouter from './routes/profile.js';
import scannerRouter from './routes/scanner.js';

export const app = express();

const appOrigin = new URL(config.APP_ORIGIN).origin;
app.use(cors({ origin: appOrigin, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use((request, _response, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    next();
    return;
  }

  const origin = request.get('origin');
  const fetchSite = request.get('sec-fetch-site');
  if ((origin && origin !== appOrigin) || fetchSite === 'cross-site') {
    next(new ApiError(403, 'CROSS_ORIGIN_REQUEST', 'Requests from this origin are not allowed.'));
    return;
  }

  next();
});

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
