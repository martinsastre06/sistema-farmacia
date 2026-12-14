import { Router } from 'express';
import { obtenerResumenReportes } from '../controllers/reporteController';

const router = Router();

router.get('/resumen', obtenerResumenReportes);

export default router;