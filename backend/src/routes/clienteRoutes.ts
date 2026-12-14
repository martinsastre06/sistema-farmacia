import { Router } from 'express';
import {
  buscarClientes,
  crearCliente,
  registrarPagoCuentaCorriente,
  obtenerMovimientosCuentaCorriente
} from '../controllers/clienteController';

const router = Router();

router.get('/', buscarClientes);
router.post('/', crearCliente);
router.post('/:id/pagos', registrarPagoCuentaCorriente);
router.get('/:id/movimientos', obtenerMovimientosCuentaCorriente);

export default router;