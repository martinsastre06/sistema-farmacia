import { Router } from 'express';
import { listarObrasSociales, crearObraSocial } from '../controllers/obraSocialController';

const router = Router();

router.get('/', listarObrasSociales);
router.post('/', crearObraSocial);

export default router;