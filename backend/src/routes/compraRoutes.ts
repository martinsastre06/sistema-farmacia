import { Router } from 'express';
import { listarCompras, crearCompra } from '../controllers/compraController';

const router = Router();

router.get('/', listarCompras);
router.post('/', crearCompra);

export default router;