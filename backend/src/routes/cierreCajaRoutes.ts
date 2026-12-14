import { Router } from 'express';
import { listarCierresCaja, crearCierreCaja } from '../controllers/cierreCajaController';

const router = Router();

router.get('/', listarCierresCaja);
router.post('/', crearCierreCaja);

export default router;