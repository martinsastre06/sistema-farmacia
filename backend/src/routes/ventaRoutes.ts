import { Router } from 'express';
import { crearVenta, obtenerVentas, devolverVenta } from '../controllers/ventaController';

const router = Router();

router.get('/', obtenerVentas);
router.post('/', crearVenta);
router.post('/:id/devolucion', devolverVenta);

export default router;