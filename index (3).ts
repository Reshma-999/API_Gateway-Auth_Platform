/**
 * Mock downstream service — responds to all /api/* routes.
 * Used in development and integration tests in place of real microservices.
 */
import express from 'express';

const app = express();
app.use(express.json());

const PORT = parseInt(process.env.PORT ?? '4000', 10);

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'mock' }));

// Simulate all 8 services
const SERVICES = ['users','orders','products','payments','notifications','inventory','analytics','search'];

for (const svc of SERVICES) {
  app.get(`/api/${svc}`, (req, res) => {
    res.json({
      service: svc,
      requestId: req.headers['x-request-id'],
      tenantId:  req.headers['x-tenant-id'],
      userId:    req.headers['x-user-id'],
      data: Array.from({ length: 5 }, (_, i) => ({ id: `${svc}-${i}`, name: `${svc} item ${i}` })),
    });
  });

  app.get(`/api/${svc}/:id`, (req, res) => {
    res.json({ service: svc, id: req.params.id, name: `${svc} item ${req.params.id}` });
  });

  app.post(`/api/${svc}`, (req, res) => {
    res.status(201).json({ service: svc, id: `${svc}-${Date.now()}`, ...req.body });
  });
}

app.listen(PORT, () => console.log(`Mock service running on port ${PORT}`));
