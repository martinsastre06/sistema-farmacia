import { useEffect, useRef, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

interface Producto {
  id: number;
  codigo_barras: string;
  troquel: string | null;
  descripcion: string;
  tipo_producto: string;
  precio_costo: number;
  alicuota_iva: number;
  precio_venta: number;
  stock_actual: number;
  stock_minimo: number;
  margen_pct?: number | null;
}

interface ObraSocial {
  id: number;
  nombre: string;
  codigo: string | null;
  porcentaje_cobertura_default: number;
  activa: boolean;
}

interface Cliente {
  id: number;
  nombre_completo: string;
  dni: string | null;
  telefono: string | null;
  obra_social_id: number | null;
  obra_social_nombre?: string | null;
  porcentaje_cobertura_default?: number | null;
  numero_afiliado: string | null;
  notas: string | null;
  saldo_cuenta_corriente?: number;
}

interface LoteVencimiento {
  id: number;
  producto_id: number;
  codigo_barras: string;
  troquel: string | null;
  descripcion: string;
  tipo_producto: string;
  numero_lote: string | null;
  fecha_vencimiento: string;
  cantidad: number;
  dias_restantes: number;
  estado_vencimiento: 'VENCIDO' | 'PROXIMO' | 'VIGENTE';
}

interface ItemRemitoDraft {
  producto_id: number;
  descripcion: string;
  codigo_barras: string;
  cantidad: string;
  precio_costo_unitario: string;
  numero_lote: string;
  fecha_vencimiento: string;
}

interface CompraResumen {
  id: number;
  proveedor: string;
  numero_comprobante: string | null;
  fecha_comprobante: string;
  total_compra: number;
  observaciones: string | null;
  cantidad_renglones: number;
}

interface FaltanteRegistrado {
  id: number;
  producto_id: number;
  codigo_barras: string;
  troquel: string | null;
  descripcion: string;
  tipo_producto: string;
  stock_actual: number;
  stock_minimo: number;
  cantidad_sugerida: number;
  motivo: string;
  estado: 'PENDIENTE' | 'PEDIDO' | 'RESUELTO';
  nota: string | null;
}

interface FaltanteSugeridoStock {
  producto_id: number;
  codigo_barras: string;
  troquel: string | null;
  descripcion: string;
  tipo_producto: string;
  stock_actual: number;
  stock_minimo: number;
  cantidad_sugerida: number;
  motivo: string;
}

interface ResumenPeriodoCaja {
  desde_ultimo_cierre: string | null;
  cantidad_ventas: number;
  total_cobrado_paciente: number;
  total_obra_social: number;
  ventas_efectivo: number;
}

interface CierreCajaRegistro {
  id: number;
  turno: string;
  fecha_cierre: string;
  efectivo_inicial: number;
  efectivo_esperado: number;
  efectivo_contado: number;
  diferencia_efectivo: number;
  total_cobrado_paciente: number;
  total_obra_social: number;
  cantidad_ventas: number;
  observaciones: string | null;
  created_at: string;
}

interface ItemCarrito {
  producto_id: number;
  codigo_barras: string;
  descripcion: string;
  tipo_producto: string;
  precio_unitario: number;
  cantidad: number;
  stock_disponible: number;
}

interface DetalleVentaItem {
  id: number;
  venta_id: number;
  producto_id: number;
  descripcion: string | null;
  codigo_barras: string | null;
  cantidad: number;
  cantidad_devuelta?: number;
  precio_unitario: number;
  subtotal: number;
  porcentaje_cobertura?: number;
  monto_cubierto?: number;
  monto_paciente?: number;
}

interface VentaHistorial {
  id: number;
  total: number;
  monto_obra_social?: number;
  monto_paciente?: number;
  monto_devuelto?: number;
  estado?: string;
  cliente_id?: number | null;
  cliente_nombre?: string | null;
  obra_social_id?: number | null;
  obra_social_nombre?: string | null;
  numero_afiliado?: string | null;
  numero_receta?: string | null;
  metodo_pago: string;
  tipo_comprobante?: string | null;
  cae: string | null;
  vencimiento_cae?: string | null;
  fecha_venta: string;
  items: DetalleVentaItem[];
}

interface ResumenMedioPago {
  metodo_pago: string;
  cantidad_ventas: number;
  total_cobrado: number;
}

interface FilaPreviewLista {
  codigo_barras: string;
  encontrado: boolean;
  producto_id?: number;
  descripcion: string | null;
  venta_actual: number | null;
  venta_nueva: number | null;
  variacion_pct?: number | null;
  costo_nuevo: number | null;
}

interface PreviewListaData {
  total_filas: number;
  encontrados: number;
  no_encontrados: number;
  filas: FilaPreviewLista[];
}

interface ResumenReportesData {
  totales: {
    cantidad_ventas: number;
    total_bruto: number;
    total_obra_social: number;
    total_cobrado_neto: number;
    total_devuelto: number;
  };
  por_rubro: Array<{
    tipo_producto: string;
    unidades_vendidas: number;
    monto_vendido: number;
    costo_vendido: number;
  }>;
  top_productos: Array<{
    producto_id: number;
    codigo_barras: string;
    descripcion: string;
    tipo_producto: string;
    unidades: number;
    total_vendido: number;
  }>;
  stock_valorizado: {
    total_productos: number;
    total_unidades: number;
    valor_costo: number;
    valor_venta: number;
  };
  auditoria: Array<{
    id: number;
    accion: string;
    entidad: string | null;
    entidad_id: number | null;
    detalle: string | null;
    created_at: string;
  }>;
}

const calcularMargenLocal = (venta: number, costo: number): number | null => {
  if (!Number.isFinite(venta) || venta <= 0 || !Number.isFinite(costo)) return null;
  return Number((((venta - costo) / venta) * 100).toFixed(2));
};

function App() {
  const inputBusquedaRef = useRef<HTMLInputElement | null>(null);

  const [busqueda, setBusqueda] = useState('');
  const [productos, setProductos] = useState<Producto[]>([]);
  const [mostrarModal, setMostrarModal] = useState(false);
  const [guardando, setGuardando] = useState(false);

  // Clientes habituales
  const [busquedaCliente, setBusquedaCliente] = useState('');
  const [clientesSugeridos, setClientesSugeridos] = useState<Cliente[]>([]);
  const [clienteSeleccionado, setClienteSeleccionado] = useState<Cliente | null>(null);
  const [mostrarDropdownClientes, setMostrarDropdownClientes] = useState(false);
  const [mostrarModalCliente, setMostrarModalCliente] = useState(false);
  const [guardandoCliente, setGuardandoCliente] = useState(false);
  const [nuevoCliente, setNuevoCliente] = useState({
    nombre_completo: '',
    dni: '',
    telefono: '',
    obra_social_id: '',
    numero_afiliado: '',
    notas: ''
  });

  // Obras Sociales y Coseguro
  const [obrasSociales, setObrasSociales] = useState<ObraSocial[]>([]);
  const [obraSocialId, setObraSocialId] = useState<string>('');
  const [numeroAfiliado, setNumeroAfiliado] = useState('');
  const [numeroReceta, setNumeroReceta] = useState('');

  // Lotes y Vencimientos
  const [productoIngresoStock, setProductoIngresoStock] = useState<Producto | null>(null);
  const [formStock, setFormStock] = useState({
    cantidad: '5',
    numero_lote: '',
    fecha_vencimiento: ''
  });
  const [guardandoStock, setGuardandoStock] = useState(false);

  const [mostrarVencimientos, setMostrarVencimientos] = useState(false);
  const [diasVencimiento, setDiasVencimiento] = useState('90');
  const [lotesVencimiento, setLotesVencimiento] = useState<LoteVencimiento[]>([]);
  const [cargandoVencimientos, setCargandoVencimientos] = useState(false);

  // Compras / Remitos
  const [mostrarRemitos, setMostrarRemitos] = useState(false);
  const [proveedorRemito, setProveedorRemito] = useState('');
  const [numeroComprobante, setNumeroComprobante] = useState('');
  const [observacionesRemito, setObservacionesRemito] = useState('');
  const [productoElegidoRemitoId, setProductoElegidoRemitoId] = useState('');
  const [itemsRemito, setItemsRemito] = useState<ItemRemitoDraft[]>([]);
  const [comprasRecientes, setComprasRecientes] = useState<CompraResumen[]>([]);
  const [guardandoRemito, setGuardandoRemito] = useState(false);

  // Lista de Faltantes
  const [mostrarFaltantes, setMostrarFaltantes] = useState(false);
  const [faltantesRegistrados, setFaltantesRegistrados] = useState<FaltanteRegistrado[]>([]);
  const [faltantesSugeridos, setFaltantesSugeridos] = useState<FaltanteSugeridoStock[]>([]);
  const [cargandoFaltantes, setCargandoFaltantes] = useState(false);
  const [productoFaltanteId, setProductoFaltanteId] = useState('');
  const [cantidadFaltante, setCantidadFaltante] = useState('3');
  const [notaFaltante, setNotaFaltante] = useState('');

  // Cierre de Caja / Turnos
  const [mostrarCierreCaja, setMostrarCierreCaja] = useState(false);
  const [turnoCierre, setTurnoCierre] = useState('GENERAL');
  const [efectivoInicial, setEfectivoInicial] = useState('0');
  const [efectivoContado, setEfectivoContado] = useState('');
  const [observacionesCierre, setObservacionesCierre] = useState('');
  const [resumenPeriodoCaja, setResumenPeriodoCaja] = useState<ResumenPeriodoCaja>({
    desde_ultimo_cierre: null,
    cantidad_ventas: 0,
    total_cobrado_paciente: 0,
    total_obra_social: 0,
    ventas_efectivo: 0
  });
  const [cierresPrevios, setCierresPrevios] = useState<CierreCajaRegistro[]>([]);
  const [guardandoCierre, setGuardandoCierre] = useState(false);

  // Reportes de Gestión
  const [mostrarReportes, setMostrarReportes] = useState(false);
  const [desdeReporte, setDesdeReporte] = useState('');
  const [hastaReporte, setHastaReporte] = useState('');
  const [cargandoReportes, setCargandoReportes] = useState(false);
  const [reportesData, setReportesData] = useState<ResumenReportesData | null>(null);

  // Estado de edición rápida de precio
  const [productoEditPrecio, setProductoEditPrecio] = useState<Producto | null>(null);
  const [formPrecio, setFormPrecio] = useState({
    precio_costo: '',
    alicuota_iva: '21.00',
    precio_venta: ''
  });
  const [guardandoPrecio, setGuardandoPrecio] = useState(false);

  // Estado de actualización masiva / listas + previsualización
  const [mostrarMasivo, setMostrarMasivo] = useState(false);
  const [modoMasivo, setModoMasivo] = useState<'PORCENTAJE' | 'LISTA'>('PORCENTAJE');
  const [porcentajeMasivo, setPorcentajeMasivo] = useState('10');
  const [rubroMasivo, setRubroMasivo] = useState('TODOS');
  const [textoLista, setTextoLista] = useState('');
  const [aplicandoMasivo, setAplicandoMasivo] = useState(false);
  const [previsualizandoLista, setPrevisualizandoLista] = useState(false);
  const [previewLista, setPreviewLista] = useState<PreviewListaData | null>(null);

  // Estado del carrito y cobro
  const [carrito, setCarrito] = useState<ItemCarrito[]>([]);
  const [medioPago, setMedioPago] = useState('EFECTIVO');
  const [pagaCon, setPagaCon] = useState('');
  const [cobrando, setCobrando] = useState(false);
  const [mensajeVenta, setMensajeVenta] = useState<string | null>(null);

  // Ticket imprimible
  const [ventaTicket, setVentaTicket] = useState<VentaHistorial | null>(null);

  // Estado de Caja y Ventas del Día
  const [mostrarCaja, setMostrarCaja] = useState(false);
  const [cargandoCaja, setCargandoCaja] = useState(false);
  const [ventasHoy, setVentasHoy] = useState<VentaHistorial[]>([]);
  const [resumenMedios, setResumenMedios] = useState<ResumenMedioPago[]>([]);
  const [totalCajaDia, setTotalCajaDia] = useState<{
    cantidad_ventas: number;
    total_general: number;
    total_obra_social?: number;
  }>({
    cantidad_ventas: 0,
    total_general: 0,
    total_obra_social: 0
  });
  const [ventaExpandidaId, setVentaExpandidaId] = useState<number | null>(null);
  const [devolviendoVentaId, setDevolviendoVentaId] = useState<number | null>(null);

  // Estado del formulario de alta de producto
  const [nuevoProducto, setNuevoProducto] = useState({
    codigo_barras: '',
    troquel: '',
    descripcion: '',
    tipo_producto: 'PERFUMERIA',
    precio_costo: '',
    alicuota_iva: '21.00',
    precio_venta: '',
    stock_actual: '0',
    stock_minimo: '5'
  });

  const cargarObrasSociales = async () => {
    try {
      const res = await fetch(`${API_URL}/api/obras-sociales`);
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        setObrasSociales(data);
      }
    } catch (error) {
      console.error('Error al cargar obras sociales:', error);
    }
  };

  const buscarClientesApi = async (termino: string) => {
    try {
      const url = termino.trim()
        ? `${API_URL}/api/clientes?q=${encodeURIComponent(termino.trim())}`
        : `${API_URL}/api/clientes`;
      const res = await fetch(url);
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        setClientesSugeridos(data);
      }
    } catch (error) {
      console.error('Error al buscar clientes:', error);
    }
  };

  const cargarVencimientos = async (diasOverride?: string) => {
    setCargandoVencimientos(true);
    try {
      const diasParam = encodeURIComponent(diasOverride ?? diasVencimiento);
      const res = await fetch(`${API_URL}/api/lotes/vencimientos?dias=${diasParam}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.mensaje || 'Error al cargar vencimientos');
      }
      setLotesVencimiento(Array.isArray(data.lotes) ? data.lotes : []);
    } catch (error) {
      console.error('Error al cargar vencimientos:', error);
    } finally {
      setCargandoVencimientos(false);
    }
  };

  const cargarCompras = async () => {
    try {
      const res = await fetch(`${API_URL}/api/compras`);
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        setComprasRecientes(data);
      }
    } catch (error) {
      console.error('Error al cargar compras:', error);
    }
  };

  const cargarFaltantes = async () => {
    setCargandoFaltantes(true);
    try {
      const res = await fetch(`${API_URL}/api/faltantes`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.mensaje || 'Error al cargar faltantes');
      }
      setFaltantesRegistrados(Array.isArray(data.registrados) ? data.registrados : []);
      setFaltantesSugeridos(Array.isArray(data.sugeridos_stock) ? data.sugeridos_stock : []);
    } catch (error) {
      console.error('Error al cargar faltantes:', error);
    } finally {
      setCargandoFaltantes(false);
    }
  };

  const cargarDatosCierreCaja = async () => {
    try {
      const res = await fetch(`${API_URL}/api/cierres-caja`);
      const data = await res.json();
      if (res.ok) {
        if (data.resumen_actual) {
          setResumenPeriodoCaja(data.resumen_actual);
        }
        setCierresPrevios(Array.isArray(data.cierres) ? data.cierres : []);
      }
    } catch (error) {
      console.error('Error al cargar datos de cierre de caja:', error);
    }
  };

  const cargarReportes = async (desdeOverride?: string, hastaOverride?: string) => {
    setCargandoReportes(true);
    try {
      const d = (desdeOverride ?? desdeReporte).trim();
      const h = (hastaOverride ?? hastaReporte).trim();
      const params = new URLSearchParams();
      if (d) params.set('desde', d);
      if (h) params.set('hasta', h);
      const qs = params.toString() ? `?${params.toString()}` : '';

      const res = await fetch(`${API_URL}/api/reportes/resumen${qs}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.mensaje || 'Error al cargar reportes');
      }
      setReportesData(data);
    } catch (error) {
      console.error('Error al cargar reportes:', error);
    } finally {
      setCargandoReportes(false);
    }
  };

  useEffect(() => {
    inputBusquedaRef.current?.focus();
    cargarObrasSociales();
    buscarClientesApi('');
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      buscarClientesApi(busquedaCliente);
    }, 200);
    return () => clearTimeout(timer);
  }, [busquedaCliente]);

  const seleccionarCliente = (cli: Cliente) => {
    setClienteSeleccionado(cli);
    setBusquedaCliente(cli.nombre_completo);
    setMostrarDropdownClientes(false);

    if (cli.obra_social_id) {
      setObraSocialId(String(cli.obra_social_id));
      setNumeroAfiliado(cli.numero_afiliado || '');
    } else {
      setObraSocialId('');
      setNumeroAfiliado('');
      setNumeroReceta('');
    }
  };

  const limpiarClienteSeleccionado = () => {
    setClienteSeleccionado(null);
    setBusquedaCliente('');
  };

  const handleCrearCliente = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardandoCliente) return;

    setGuardandoCliente(true);
    try {
      const res = await fetch(`${API_URL}/api/clientes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre_completo: nuevoCliente.nombre_completo,
          dni: nuevoCliente.dni || null,
          telefono: nuevoCliente.telefono || null,
          obra_social_id: nuevoCliente.obra_social_id ? Number(nuevoCliente.obra_social_id) : null,
          numero_afiliado: nuevoCliente.numero_afiliado || null,
          notas: nuevoCliente.notas || null
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.mensaje || 'No se pudo registrar el cliente');
      }

      seleccionarCliente(data);
      await buscarClientesApi('');
      setNuevoCliente({
        nombre_completo: '',
        dni: '',
        telefono: '',
        obra_social_id: '',
        numero_afiliado: '',
        notas: ''
      });
      setMostrarModalCliente(false);
    } catch (error: any) {
      alert(error?.message || 'Error al guardar el cliente');
    } finally {
      setGuardandoCliente(false);
    }
  };

  const cargarCajaYVentas = async () => {
    setCargandoCaja(true);
    try {
      const res = await fetch(`${API_URL}/api/ventas`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.mensaje || 'Error al cargar la caja');
      }

      setVentasHoy(Array.isArray(data.ventas) ? data.ventas : []);
      setResumenMedios(Array.isArray(data.por_medio_pago) ? data.por_medio_pago : []);
      setTotalCajaDia(
        data.resumen_general || { cantidad_ventas: 0, total_general: 0, total_obra_social: 0 }
      );
    } catch (error) {
      console.error('Error al cargar historial de ventas:', error);
    } finally {
      setCargandoCaja(false);
    }
  };

  const handleAnularDevolverVenta = async (venta: VentaHistorial) => {
    if (devolviendoVentaId) return;
    const confirmar = window.confirm(
      `¿Confirmar devolución / anulación de la Venta #${venta.id} por $${Number(
        venta.monto_paciente ?? venta.total
      ).toFixed(2)}? Se reingresará el stock y lotes.`
    );
    if (!confirmar) return;

    setDevolviendoVentaId(venta.id);
    try {
      const res = await fetch(`${API_URL}/api/ventas/${venta.id}/devolver`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ motivo: 'Devolución desde Caja del Día' })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.mensaje || 'No se pudo procesar la devolución');
      }

      alert(data?.mensaje || `Venta #${venta.id} devuelta con éxito.`);
      await Promise.all([cargarCajaYVentas(), refrescarBusquedaActual(), buscarClientesApi(busquedaCliente)]);
      if (mostrarCierreCaja) cargarDatosCierreCaja();
      if (mostrarReportes) cargarReportes();
    } catch (error: any) {
      alert(error?.message || 'Error al devolver la venta');
    } finally {
      setDevolviendoVentaId(null);
    }
  };

  const refrescarBusquedaActual = async (terminoActual?: string) => {
    const q = (terminoActual ?? busqueda).trim();
    if (!q) return;

    try {
      const res = await fetch(
        `${API_URL}/api/productos/buscar?q=${encodeURIComponent(q)}`
      );
      const data = await res.json();
      if (Array.isArray(data)) {
        setProductos(data);
        const preciosPorId = new Map(
          data.map((p: Producto) => [Number(p.id), Number(p.precio_venta ?? 0)])
        );
        setCarrito((prev) =>
          prev.map((item) =>
            preciosPorId.has(item.producto_id)
              ? { ...item, precio_unitario: preciosPorId.get(item.producto_id) ?? item.precio_unitario }
              : item
          )
        );
      }
    } catch {
      // Ignorar error de refresco secundario
    }
  };

  // Remitos helpers
  const handleAgregarRenglonRemito = () => {
    const prod = productos.find((p) => String(p.id) === productoElegidoRemitoId);
    if (!prod) {
      alert('Seleccioná un producto de los buscados para sumar al remito.');
      return;
    }

    setItemsRemito((prev) => [
      ...prev,
      {
        producto_id: prod.id,
        descripcion: prod.descripcion,
        codigo_barras: prod.codigo_barras,
        cantidad: '5',
        precio_costo_unitario: String(prod.precio_costo ?? 0),
        numero_lote: '',
        fecha_vencimiento: ''
      }
    ]);
    setProductoElegidoRemitoId('');
  };

  const handleGuardarRemito = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardandoRemito) return;

    if (!proveedorRemito.trim()) {
      alert('Ingresá el nombre del proveedor o droguería.');
      return;
    }
    if (itemsRemito.length === 0) {
      alert('Agregá al menos un renglón al remito.');
      return;
    }

    setGuardandoRemito(true);
    try {
      const payloadItems = itemsRemito.map((it) => ({
        producto_id: it.producto_id,
        cantidad: parseInt(it.cantidad, 10),
        precio_costo_unitario: parseFloat(it.precio_costo_unitario) || 0,
        numero_lote: it.numero_lote.trim() || null,
        fecha_vencimiento: it.fecha_vencimiento.trim() || null
      }));

      const res = await fetch(`${API_URL}/api/compras`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          proveedor: proveedorRemito.trim(),
          numero_comprobante: numeroComprobante.trim() || null,
          observaciones: observacionesRemito.trim() || null,
          items: payloadItems
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.mensaje || 'No se pudo registrar el remito');
      }

      alert(`Remito #${data?.compra?.id || ''} registrado correctamente.`);
      setProveedorRemito('');
      setNumeroComprobante('');
      setObservacionesRemito('');
      setItemsRemito([]);
      await Promise.all([cargarCompras(), refrescarBusquedaActual()]);
      if (mostrarFaltantes) cargarFaltantes();
      if (mostrarVencimientos) cargarVencimientos();
    } catch (error: any) {
      alert(error?.message || 'Error al registrar el remito');
    } finally {
      setGuardandoRemito(false);
    }
  };

  // Faltantes helpers
  const handleAgregarFaltanteManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const prodId = Number(productoFaltanteId);
    const cant = parseInt(cantidadFaltante, 10);
    if (!Number.isInteger(prodId) || prodId <= 0) {
      alert('Seleccioná un producto.');
      return;
    }
    if (!Number.isInteger(cant) || cant <= 0) {
      alert('Ingresá una cantidad sugerida mayor a 0.');
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/faltantes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          producto_id: prodId,
          cantidad_sugerida: cant,
          nota: notaFaltante.trim() || null,
          motivo: 'MANUAL'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.mensaje || 'Error al guardar faltante');
      setProductoFaltanteId('');
      setCantidadFaltante('3');
      setNotaFaltante('');
      await cargarFaltantes();
    } catch (error: any) {
      alert(error?.message || 'Error al agregar faltante');
    }
  };

  const handleRegistrarSugeridoComoFaltante = async (sug: FaltanteSugeridoStock) => {
    try {
      const res = await fetch(`${API_URL}/api/faltantes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          producto_id: sug.producto_id,
          cantidad_sugerida: sug.cantidad_sugerida,
          motivo: sug.motivo
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.mensaje || 'Error al registrar faltante');
      await cargarFaltantes();
    } catch (error: any) {
      alert(error?.message || 'Error al registrar faltante');
    }
  };

  const handleCambiarEstadoFaltante = async (id: number, estado: 'PENDIENTE' | 'PEDIDO' | 'RESUELTO') => {
    try {
      const res = await fetch(`${API_URL}/api/faltantes/${id}/estado`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.mensaje || 'Error al actualizar estado');
      await cargarFaltantes();
    } catch (error: any) {
      alert(error?.message || 'Error al actualizar estado');
    }
  };

  // Cierre de caja helpers
  const inicialNum = parseFloat(efectivoInicial) || 0;
  const efectivoEsperadoCalculado = Number(
    (inicialNum + Number(resumenPeriodoCaja.ventas_efectivo || 0)).toFixed(2)
  );
  const contadoNum = parseFloat(efectivoContado);
  const tieneContado = efectivoContado.trim() !== '' && !Number.isNaN(contadoNum);
  const diferenciaCalculada = tieneContado
    ? Number((contadoNum - efectivoEsperadoCalculado).toFixed(2))
    : null;

  const handleConfirmarCierreCaja = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardandoCierre) return;

    if (!tieneContado || contadoNum < 0) {
      alert('Ingresá el efectivo contado en caja.');
      return;
    }

    setGuardandoCierre(true);
    try {
      const res = await fetch(`${API_URL}/api/cierres-caja`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          turno: turnoCierre,
          efectivo_inicial: inicialNum,
          efectivo_contado: contadoNum,
          observaciones: observacionesCierre.trim() || null
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.mensaje || 'No se pudo registrar el cierre de caja');
      }

      alert(
        `Cierre #${data.id} (${data.turno}) registrado · Diferencia: $${Number(
          data.diferencia_efectivo || 0
        ).toFixed(2)}`
      );
      setEfectivoContado('');
      setObservacionesCierre('');
      await cargarDatosCierreCaja();
    } catch (error: any) {
      alert(error?.message || 'Error al registrar cierre de caja');
    } finally {
      setGuardandoCierre(false);
    }
  };

  const agregarAlCarrito = (prod: Producto) => {
    const stockDisp = Number(prod.stock_actual ?? 0);
    if (stockDisp <= 0) {
      alert(`"${prod.descripcion}" no tiene stock disponible.`);
      return;
    }

    setMensajeVenta(null);
    const precio = Number(prod.precio_venta) || 0;

    setCarrito((prev) => {
      const existente = prev.find((item) => item.producto_id === prod.id);
      if (existente) {
        if (existente.cantidad + 1 > stockDisp) {
          alert(`Stock máximo disponible para "${prod.descripcion}": ${stockDisp}`);
          return prev;
        }
        return prev.map((item) =>
          item.producto_id === prod.id
            ? {
                ...item,
                cantidad: item.cantidad + 1,
                precio_unitario: precio,
                stock_disponible: stockDisp
              }
            : item
        );
      }

      return [
        ...prev,
        {
          producto_id: prod.id,
          codigo_barras: prod.codigo_barras,
          descripcion: prod.descripcion,
          tipo_producto: prod.tipo_producto,
          precio_unitario: precio,
          cantidad: 1,
          stock_disponible: stockDisp
        }
      ];
    });
  };

  const handleBuscar = async (e: React.FormEvent) => {
    e.preventDefault();
    const termino = busqueda.trim();
    if (!termino) return;

    try {
      const res = await fetch(
        `${API_URL}/api/productos/buscar?q=${encodeURIComponent(termino)}`
      );
      const data = await res.json();
      const lista: Producto[] = Array.isArray(data) ? data : [];
      setProductos(lista);

      const coincidenciaExacta = lista.find(
        (p) =>
          p.codigo_barras?.trim() === termino ||
          (p.troquel && p.troquel.trim() === termino)
      );

      if (coincidenciaExacta && lista.length === 1) {
        agregarAlCarrito(coincidenciaExacta);
        setBusqueda('');
        setTimeout(() => inputBusquedaRef.current?.focus(), 0);
      }
    } catch (error) {
      console.error('Error al buscar productos:', error);
    }
  };

  const handleCrearProducto = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuardando(true);

    try {
      const res = await fetch(`${API_URL}/api/productos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...nuevoProducto,
          troquel: nuevoProducto.troquel.trim() || null,
          origen_precio: 'MANUAL',
          precio_costo: parseFloat(nuevoProducto.precio_costo) || 0,
          alicuota_iva: parseFloat(nuevoProducto.alicuota_iva) || 21.0,
          precio_venta: parseFloat(nuevoProducto.precio_venta) || 0,
          stock_actual: parseInt(nuevoProducto.stock_actual, 10) || 0,
          stock_minimo: parseInt(nuevoProducto.stock_minimo, 10) || 5
        })
      });

      if (!res.ok) throw new Error('Error al guardar el producto');

      const creado = await res.json();

      setProductos([creado]);
      setNuevoProducto({
        codigo_barras: '',
        troquel: '',
        descripcion: '',
        tipo_producto: 'PERFUMERIA',
        precio_costo: '',
        alicuota_iva: '21.00',
        precio_venta: '',
        stock_actual: '0',
        stock_minimo: '5'
      });
      setMostrarModal(false);
      setTimeout(() => inputBusquedaRef.current?.focus(), 0);
    } catch (error) {
      console.error('Error:', error);
      alert('No se pudo guardar el producto. Revisá que el código de barras no esté repetido.');
    } finally {
      setGuardando(false);
    }
  };

  const abrirModalPrecio = (prod: Producto) => {
    setProductoEditPrecio(prod);
    setFormPrecio({
      precio_costo: String(prod.precio_costo ?? 0),
      alicuota_iva: Number(prod.alicuota_iva ?? 21).toFixed(2),
      precio_venta: String(prod.precio_venta ?? 0)
    });
  };

  const handleGuardarPrecio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productoEditPrecio || guardandoPrecio) return;

    setGuardandoPrecio(true);
    try {
      const res = await fetch(
        `${API_URL}/api/productos/${productoEditPrecio.id}/precio`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            precio_costo: parseFloat(formPrecio.precio_costo) || 0,
            alicuota_iva: parseFloat(formPrecio.alicuota_iva) || 21.0,
            precio_venta: parseFloat(formPrecio.precio_venta) || 0,
            origen_precio: 'MANUAL'
          })
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.mensaje || 'No se pudo actualizar el precio');
      }

      const nuevoPrecioVenta = Number(data.precio_venta ?? 0);
      setProductos((prev) =>
        prev.map((item) => (item.id === productoEditPrecio.id ? data : item))
      );
      setCarrito((prev) =>
        prev.map((item) =>
          item.producto_id === productoEditPrecio.id
            ? { ...item, precio_unitario: nuevoPrecioVenta }
            : item
        )
      );
      setProductoEditPrecio(null);
    } catch (error: any) {
      alert(error?.message || 'Error al actualizar el precio');
    } finally {
      setGuardandoPrecio(false);
    }
  };

  const parsearLineasLista = (raw: string) => {
    return raw
      .split(/\r?\n/)
      .map((linea) => linea.trim())
      .filter(Boolean)
      .map((linea) => {
        const partes = linea.split(/[;,|]/).map((p) => p.trim());
        const codigo_barras = partes[0] || '';
        if (partes.length >= 3) {
          return {
            codigo_barras,
            precio_costo: parseFloat(partes[1]),
            precio_venta: parseFloat(partes[2])
          };
        }
        return {
          codigo_barras,
          precio_venta: parseFloat(partes[1])
        };
      });
  };

  const handlePrevisualizarLista = async () => {
    const items = parsearLineasLista(textoLista);
    if (items.length === 0) {
      alert('Pegá al menos una fila para previsualizar.');
      return;
    }

    setPrevisualizandoLista(true);
    try {
      const res = await fetch(`${API_URL}/api/productos/previsualizar-lista`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.mensaje || 'No se pudo previsualizar la lista');
      }
      setPreviewLista(data);
    } catch (error: any) {
      alert(error?.message || 'Error al previsualizar lista');
    } finally {
      setPrevisualizandoLista(false);
    }
  };

  const handleAplicarMasivo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (aplicandoMasivo) return;

    setAplicandoMasivo(true);
    try {
      const payload =
        modoMasivo === 'PORCENTAJE'
          ? {
              modo: 'PORCENTAJE',
              porcentaje: parseFloat(porcentajeMasivo),
              tipo_producto: rubroMasivo
            }
          : {
              modo: 'LISTA',
              items: parsearLineasLista(textoLista)
            };

      const res = await fetch(`${API_URL}/api/productos/actualizar-precios`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.mensaje || 'No se pudo aplicar la actualización masiva');
      }

      const extraNoEncontrados =
        Array.isArray(data.no_encontrados) && data.no_encontrados.length > 0
          ? `\nCódigos no encontrados: ${data.no_encontrados.join(', ')}`
          : '';

      alert(`${data.mensaje || 'Precios actualizados'}${extraNoEncontrados}`);
      setMostrarMasivo(false);
      setTextoLista('');
      setPreviewLista(null);
      await refrescarBusquedaActual();
    } catch (error: any) {
      alert(error?.message || 'Error al aplicar actualización masiva');
    } finally {
      setAplicandoMasivo(false);
    }
  };

  const abrirModalIngresoStock = (prod: Producto) => {
    setProductoIngresoStock(prod);
    setFormStock({
      cantidad: '5',
      numero_lote: '',
      fecha_vencimiento: ''
    });
  };

  const handleGuardarIngresoStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productoIngresoStock || guardandoStock) return;

    const cant = parseInt(formStock.cantidad, 10);
    if (!Number.isInteger(cant) || cant === 0) {
      alert('Ingresá una cantidad entera distinta de 0.');
      return;
    }

    setGuardandoStock(true);
    try {
      const tieneVencimiento = formStock.fecha_vencimiento.trim() !== '';

      if (tieneVencimiento && cant <= 0) {
        throw new Error('Para registrar un lote con vencimiento, la cantidad debe ser mayor a 0.');
      }

      let productoActualizado: Producto;

      if (tieneVencimiento) {
        const res = await fetch(`${API_URL}/api/lotes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            producto_id: productoIngresoStock.id,
            cantidad: cant,
            fecha_vencimiento: formStock.fecha_vencimiento.trim(),
            numero_lote: formStock.numero_lote.trim() || null
          })
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.mensaje || 'No se pudo registrar el lote');
        }
        productoActualizado = data.producto;
      } else {
        const res = await fetch(`${API_URL}/api/productos/${productoIngresoStock.id}/stock`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ delta: cant })
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.mensaje || 'No se pudo actualizar el stock');
        }
        productoActualizado = data;
      }

      setProductos((prev) =>
        prev.map((item) => (item.id === productoIngresoStock.id ? productoActualizado : item))
      );
      setCarrito((prev) =>
        prev.map((item) =>
          item.producto_id === productoIngresoStock.id
            ? { ...item, stock_disponible: Number(productoActualizado.stock_actual ?? 0) }
            : item
        )
      );

      setProductoIngresoStock(null);
      if (mostrarVencimientos) {
        cargarVencimientos();
      }
      if (mostrarFaltantes) {
        cargarFaltantes();
      }
    } catch (error: any) {
      alert(error?.message || 'Error al ingresar stock');
    } finally {
      setGuardandoStock(false);
    }
  };

  const cambiarCantidad = (productoId: number, delta: number) => {
    setCarrito((prev) =>
      prev
        .map((item) => {
          if (item.producto_id !== productoId) return item;
          const nuevaCantidad = item.cantidad + delta;
          if (nuevaCantidad > item.stock_disponible) {
            alert(`Stock máximo disponible: ${item.stock_disponible}`);
            return item;
          }
          return { ...item, cantidad: nuevaCantidad };
        })
        .filter((item) => item.cantidad > 0)
    );
  };

  const quitarDelCarrito = (productoId: number) => {
    setCarrito((prev) => prev.filter((item) => item.producto_id !== productoId));
  };

  const obraSocialSeleccionada = obrasSociales.find(
    (os) => String(os.id) === obraSocialId
  );

  const porcentajeCoberturaOs = obraSocialSeleccionada
    ? Number(obraSocialSeleccionada.porcentaje_cobertura_default ?? 0)
    : 0;

  const desgloseCarrito = carrito.map((item) => {
    const subtotal = Number((item.precio_unitario * item.cantidad).toFixed(2));
    const aplicaOs =
      Boolean(obraSocialSeleccionada) &&
      String(item.tipo_producto || '').toUpperCase() === 'MEDICAMENTO';
    const pct = aplicaOs ? porcentajeCoberturaOs : 0;
    const cubierto = Number(((subtotal * pct) / 100).toFixed(2));
    const aPagarPaciente = Number((subtotal - cubierto).toFixed(2));

    return {
      ...item,
      subtotal,
      pctCobertura: pct,
      cubierto,
      aPagarPaciente
    };
  });

  const totalVenta = Number(
    desgloseCarrito.reduce((acc, item) => acc + item.subtotal, 0).toFixed(2)
  );
  const totalObraSocialCarrito = Number(
    desgloseCarrito.reduce((acc, item) => acc + item.cubierto, 0).toFixed(2)
  );
  const totalPacienteCarrito = Number(
    desgloseCarrito.reduce((acc, item) => acc + item.aPagarPaciente, 0).toFixed(2)
  );

  const montoPagado = parseFloat(pagaCon);
  const tieneMontoPagado =
    medioPago === 'EFECTIVO' && pagaCon.trim() !== '' && !Number.isNaN(montoPagado);
  const vuelto = tieneMontoPagado ? montoPagado - totalPacienteCarrito : null;

  const handleConfirmarVenta = async () => {
    if (carrito.length === 0 || cobrando) return;

    if (medioPago === 'CUENTA_CORRIENTE' && !clienteSeleccionado) {
      alert('Seleccioná un cliente habitual para cobrar en Cuenta Corriente.');
      return;
    }

    setCobrando(true);
    setMensajeVenta(null);

    try {
      const res = await fetch(`${API_URL}/api/ventas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          metodo_pago: medioPago,
          cliente_id: clienteSeleccionado ? clienteSeleccionado.id : null,
          obra_social_id: obraSocialSeleccionada ? obraSocialSeleccionada.id : null,
          numero_afiliado: obraSocialSeleccionada ? numeroAfiliado.trim() || null : null,
          numero_receta: obraSocialSeleccionada ? numeroReceta.trim() || null : null,
          items: carrito.map((item) => ({
            producto_id: item.producto_id,
            cantidad: item.cantidad
          }))
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.mensaje || 'No se pudo registrar la venta');
      }

      const vendidosPorId = new Map(
        carrito.map((item) => [item.producto_id, item.cantidad])
      );
      setProductos((prev) =>
        prev.map((prod) => {
          const cantVendida = vendidosPorId.get(prod.id);
          if (!cantVendida) return prod;
          return {
            ...prod,
            stock_actual: Math.max(0, Number(prod.stock_actual ?? 0) - cantVendida)
          };
        })
      );

      if (data?.venta) {
        setVentaTicket({
          id: data.venta.id,
          total: Number(data.venta.total ?? totalVenta),
          monto_obra_social: Number(data.venta.monto_obra_social ?? totalObraSocialCarrito),
          monto_paciente: Number(data.venta.monto_paciente ?? totalPacienteCarrito),
          cliente_nombre: clienteSeleccionado?.nombre_completo ?? null,
          obra_social_nombre: obraSocialSeleccionada?.nombre ?? null,
          numero_afiliado: obraSocialSeleccionada ? numeroAfiliado.trim() || null : null,
          numero_receta: obraSocialSeleccionada ? numeroReceta.trim() || null : null,
          metodo_pago: medioPago,
          cae: data.venta.cae ?? null,
          fecha_venta: data.venta.fecha_venta || new Date().toISOString(),
          items: Array.isArray(data.items)
            ? data.items
            : desgloseCarrito.map((d, idx) => ({
                id: idx + 1,
                venta_id: data.venta.id,
                producto_id: d.producto_id,
                descripcion: d.descripcion,
                codigo_barras: d.codigo_barras,
                cantidad: d.cantidad,
                precio_unitario: d.precio_unitario,
                subtotal: d.subtotal,
                porcentaje_cobertura: d.pctCobertura,
                monto_cubierto: d.cubierto,
                monto_paciente: d.aPagarPaciente
              }))
        });
      }

      const nroVenta = data?.venta?.id ? `#${data.venta.id}` : '';
      const textoVuelto =
        medioPago === 'EFECTIVO' && vuelto !== null && vuelto >= 0
          ? ` · Vuelto: $${vuelto.toFixed(2)}`
          : '';
      const textoOs =
        obraSocialSeleccionada && totalObraSocialCarrito > 0
          ? ` (${obraSocialSeleccionada.nombre}: cubre $${totalObraSocialCarrito.toFixed(2)})`
          : '';
      const textoCliente = clienteSeleccionado
        ? ` · Cliente: ${clienteSeleccionado.nombre_completo}`
        : '';

      setCarrito([]);
      setPagaCon('');
      setMedioPago('EFECTIVO');
      setObraSocialId('');
      setNumeroAfiliado('');
      setNumeroReceta('');
      setClienteSeleccionado(null);
      setBusquedaCliente('');
      setMensajeVenta(
        `Venta ${nroVenta} registrada${textoCliente} · Cobrado al paciente: $${totalPacienteCarrito.toFixed(2)} (${medioPago})${textoOs}${textoVuelto}.`
      );
      setTimeout(() => inputBusquedaRef.current?.focus(), 0);

      if (mostrarCaja) cargarCajaYVentas();
      if (mostrarVencimientos) cargarVencimientos();
      if (mostrarFaltantes) cargarFaltantes();
      if (mostrarCierreCaja) cargarDatosCierreCaja();
      if (mostrarReportes) cargarReportes();
    } catch (error: any) {
      console.error('Error al confirmar venta:', error);
      alert(error?.message || 'Error al registrar la venta');
    } finally {
      setCobrando(false);
    }
  };

  const renderBadgeStock = (prod: Producto) => {
    const actual = Number(prod.stock_actual ?? 0);
    const minimo = Number(prod.stock_minimo ?? 5);

    if (actual <= 0) {
      return (
        <span className="inline-block px-2 py-0.5 text-xs font-semibold rounded-full bg-red-100 text-red-700">
          Sin stock (0)
        </span>
      );
    }
    if (actual <= minimo) {
      return (
        <span className="inline-block px-2 py-0.5 text-xs font-semibold rounded-full bg-amber-100 text-amber-800">
          Bajo ({actual})
        </span>
      );
    }
    return (
      <span className="inline-block px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-700">
        {actual} un.
      </span>
    );
  };

  const formatearFechaCorta = (isoDate: string) => {
    const soloFecha = String(isoDate || '').slice(0, 10);
    const partes = soloFecha.split('-');
    if (partes.length === 3) {
      return `${partes[2]}/${partes[1]}/${partes[0]}`;
    }
    return soloFecha;
  };

  const margenFormPrecio = calcularMargenLocal(
    parseFloat(formPrecio.precio_venta) || 0,
    parseFloat(formPrecio.precio_costo) || 0
  );

  return (
    <div className="min-h-screen bg-gray-100 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="bg-white rounded-lg shadow-md p-6">
          {/* Encabezado */}
          <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
            <h1 className="text-2xl font-bold text-gray-800">💊 Sistema de Farmacia - Caja / POS</h1>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = !mostrarRemitos;
                  setMostrarRemitos(next);
                  if (next) cargarCompras();
                }}
                className="bg-indigo-600 text-white px-3.5 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition cursor-pointer"
              >
                {mostrarRemitos ? 'Ocultar Remitos' : 'Remitos / Compras'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !mostrarFaltantes;
                  setMostrarFaltantes(next);
                  if (next) cargarFaltantes();
                }}
                className="bg-orange-600 text-white px-3.5 py-2 rounded-lg text-sm font-medium hover:bg-orange-700 transition cursor-pointer"
              >
                {mostrarFaltantes ? 'Ocultar Faltantes' : 'Faltantes'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !mostrarVencimientos;
                  setMostrarVencimientos(next);
                  if (next) cargarVencimientos();
                }}
                className="bg-rose-600 text-white px-3.5 py-2 rounded-lg text-sm font-medium hover:bg-rose-700 transition cursor-pointer"
              >
                {mostrarVencimientos ? 'Ocultar Vencimientos' : 'Vencimientos'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewLista(null);
                  setMostrarMasivo(true);
                }}
                className="bg-amber-600 text-white px-3.5 py-2 rounded-lg text-sm font-medium hover:bg-amber-700 transition cursor-pointer"
              >
                Listas / Masivo
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !mostrarCaja;
                  setMostrarCaja(next);
                  if (next) cargarCajaYVentas();
                }}
                className="bg-slate-800 text-white px-3.5 py-2 rounded-lg text-sm font-medium hover:bg-slate-900 transition cursor-pointer"
              >
                {mostrarCaja ? 'Ocultar Caja' : 'Caja del Día'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !mostrarCierreCaja;
                  setMostrarCierreCaja(next);
                  if (next) cargarDatosCierreCaja();
                }}
                className="bg-purple-700 text-white px-3.5 py-2 rounded-lg text-sm font-medium hover:bg-purple-800 transition cursor-pointer"
              >
                {mostrarCierreCaja ? 'Ocultar Cierre' : 'Cerrar Caja'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !mostrarReportes;
                  setMostrarReportes(next);
                  if (next) cargarReportes();
                }}
                className="bg-teal-700 text-white px-3.5 py-2 rounded-lg text-sm font-medium hover:bg-teal-800 transition cursor-pointer"
              >
                {mostrarReportes ? 'Ocultar Reportes' : 'Reportes'}
              </button>
              <button
                type="button"
                onClick={() => setMostrarModal(true)}
                className="bg-emerald-600 text-white px-3.5 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition cursor-pointer"
              >
                + Nuevo Producto
              </button>
            </div>
          </div>

          {/* Formulario de búsqueda (Pistola o manual) */}
          <form onSubmit={handleBuscar} className="flex gap-2 mb-6">
            <input
              ref={inputBusquedaRef}
              type="text"
              placeholder="Escanear código de barra o buscar producto..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="flex-1 px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition cursor-pointer"
            >
              Buscar
            </button>
          </form>

          {/* Listado de resultados */}
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-200 text-gray-700 text-sm">
                  <th className="p-3">Código</th>
                  <th className="p-3">Descripción</th>
                  <th className="p-3">Tipo</th>
                  <th className="p-3 text-center">Stock</th>
                  <th className="p-3 text-right">Precio Venta</th>
                  <th className="p-3 text-right">Margen</th>
                  <th className="p-3 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {productos.length > 0 ? (
                  productos.map((prod) => {
                    const margenVal =
                      prod.margen_pct !== undefined && prod.margen_pct !== null
                        ? Number(prod.margen_pct)
                        : calcularMargenLocal(
                            Number(prod.precio_venta ?? 0),
                            Number(prod.precio_costo ?? 0)
                          );

                    return (
                      <tr
                        key={prod.id}
                        onClick={() => agregarAlCarrito(prod)}
                        className="border-t hover:bg-blue-50/60 transition cursor-pointer"
                      >
                        <td className="p-3 text-sm text-gray-600">{prod.codigo_barras}</td>
                        <td className="p-3 font-medium text-gray-800">{prod.descripcion}</td>
                        <td className="p-3 text-sm text-gray-500">{prod.tipo_producto}</td>
                        <td className="p-3 text-center">{renderBadgeStock(prod)}</td>
                        <td className="p-3 text-right font-bold text-green-600">
                          ${Number(prod.precio_venta).toFixed(2)}
                        </td>
                        <td className="p-3 text-right text-xs font-semibold">
                          {margenVal !== null ? (
                            <span
                              className={
                                margenVal < 0
                                  ? 'text-red-700'
                                  : margenVal < 15
                                  ? 'text-amber-700'
                                  : 'text-slate-700'
                              }
                            >
                              {margenVal.toFixed(1)}%
                            </span>
                          ) : (
                            <span className="text-gray-400">-</span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                agregarAlCarrito(prod);
                              }}
                              disabled={Number(prod.stock_actual ?? 0) <= 0}
                              className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white text-xs font-medium px-3 py-1.5 rounded-md cursor-pointer disabled:cursor-not-allowed"
                            >
                              + Agregar
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                abrirModalIngresoStock(prod);
                              }}
                              title="Ingresar stock y vencimiento/lote"
                              className="bg-gray-100 hover:bg-gray-200 text-gray-700 border text-xs font-medium px-2.5 py-1.5 rounded-md cursor-pointer"
                            >
                              + Stock
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                abrirModalPrecio(prod);
                              }}
                              title="Editar costo, IVA y precio de venta"
                              className="bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-medium px-2.5 py-1.5 rounded-md cursor-pointer"
                            >
                              Precio
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-gray-400">
                      No hay productos encontrados o cargados todavía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Panel de Reportes de Gestión */}
        {mostrarReportes && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-xl font-bold text-gray-800">📈 Reportes de Gestión y Auditoría</h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={desdeReporte}
                  onChange={(e) => setDesdeReporte(e.target.value)}
                  className="px-2.5 py-1.5 border rounded-lg text-sm bg-white"
                />
                <input
                  type="date"
                  value={hastaReporte}
                  onChange={(e) => setHastaReporte(e.target.value)}
                  className="px-2.5 py-1.5 border rounded-lg text-sm bg-white"
                />
                <button
                  type="button"
                  onClick={() => cargarReportes()}
                  disabled={cargandoReportes}
                  className="text-sm bg-teal-700 hover:bg-teal-800 text-white px-3.5 py-1.5 rounded-lg cursor-pointer"
                >
                  {cargandoReportes ? 'Cargando...' : 'Aplicar filtro'}
                </button>
              </div>
            </div>

            {reportesData && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-teal-50 border border-teal-200">
                    <span className="text-xs text-teal-800 block">
                      Cobrado neto ({reportesData.totales.cantidad_ventas} v.)
                    </span>
                    <span className="text-lg font-bold text-teal-900">
                      ${Number(reportesData.totales.total_cobrado_neto || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200">
                    <span className="text-xs text-indigo-800 block">Cobertura OS</span>
                    <span className="text-lg font-bold text-indigo-900">
                      ${Number(reportesData.totales.total_obra_social || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border">
                    <span className="text-xs text-gray-600 block">Stock a costo</span>
                    <span className="text-lg font-bold text-gray-800">
                      ${Number(reportesData.stock_valorizado.valor_costo || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                    <span className="text-xs text-emerald-800 block">Stock a venta</span>
                    <span className="text-lg font-bold text-emerald-900">
                      ${Number(reportesData.stock_valorizado.valor_venta || 0).toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="border rounded-lg p-3">
                    <h3 className="text-sm font-bold text-gray-700 mb-2">Ventas por rubro</h3>
                    <div className="divide-y text-sm">
                      {reportesData.por_rubro.map((r) => (
                        <div key={r.tipo_producto} className="py-2 flex justify-between">
                          <span>
                            <strong>{r.tipo_producto}</strong> ({r.unidades_vendidas} un.)
                          </span>
                          <span className="font-semibold text-gray-800">
                            ${Number(r.monto_vendido || 0).toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="border rounded-lg p-3">
                    <h3 className="text-sm font-bold text-gray-700 mb-2">Top productos vendidos</h3>
                    <div className="divide-y text-sm">
                      {reportesData.top_productos.map((tp) => (
                        <div key={tp.producto_id} className="py-2 flex justify-between gap-2">
                          <span className="truncate">
                            {tp.descripcion} <strong>({tp.unidades} un.)</strong>
                          </span>
                          <span className="font-semibold text-emerald-700">
                            ${Number(tp.total_vendido || 0).toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {reportesData.auditoria.length > 0 && (
                  <div className="border rounded-lg p-3">
                    <h3 className="text-sm font-bold text-gray-700 mb-2">Últimas acciones auditadas</h3>
                    <div className="divide-y text-xs text-gray-600 max-h-40 overflow-y-auto">
                      {reportesData.auditoria.map((a) => (
                        <div key={a.id} className="py-1.5 flex justify-between gap-2">
                          <span>
                            <strong className="text-gray-800">{a.accion}</strong>
                            {a.detalle ? ` · ${a.detalle}` : ''}
                          </span>
                          <span className="text-gray-400">
                            {new Date(a.created_at).toLocaleString('es-AR', {
                              timeZone: 'America/Argentina/Cordoba',
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Panel de Ingreso de Compras / Remitos */}
        {mostrarRemitos && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-800">📦 Ingreso de Compras / Remitos</h2>
              <button
                type="button"
                onClick={cargarCompras}
                className="text-sm bg-gray-100 hover:bg-gray-200 border px-3 py-1.5 rounded-lg text-gray-700 cursor-pointer"
              >
                Actualizar historial
              </button>
            </div>

            <form onSubmit={handleGuardarRemito} className="space-y-4 mb-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Proveedor / Droguería *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Droguería Kellerof / Monroe"
                    value={proveedorRemito}
                    onChange={(e) => setProveedorRemito(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    N° Remito / Factura
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: R-0004-00012345"
                    value={numeroComprobante}
                    onChange={(e) => setNumeroComprobante(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Observaciones
                  </label>
                  <input
                    type="text"
                    placeholder="Opcional"
                    value={observacionesRemito}
                    onChange={(e) => setObservacionesRemito(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-end gap-2 p-3 rounded-lg bg-slate-50 border">
                <div className="flex-1 min-w-[220px]">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Agregar producto buscado al remito
                  </label>
                  <select
                    value={productoElegidoRemitoId}
                    onChange={(e) => setProductoElegidoRemitoId(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">
                      {productos.length > 0
                        ? 'Seleccionar producto...'
                        : 'Primero buscá productos arriba'}
                    </option>
                    {productos.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.descripcion} ({p.codigo_barras}) · Stock: {p.stock_actual}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleAgregarRenglonRemito}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2 rounded-lg cursor-pointer"
                >
                  + Agregar Renglón
                </button>
              </div>

              {itemsRemito.length > 0 && (
                <div className="border rounded-lg overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-indigo-50 text-indigo-900">
                        <th className="p-2.5">Producto</th>
                        <th className="p-2.5 w-24">Cant.</th>
                        <th className="p-2.5 w-28">Costo ($)</th>
                        <th className="p-2.5 w-28">Lote</th>
                        <th className="p-2.5 w-36">Vencimiento</th>
                        <th className="p-2.5 w-16 text-center">Quitar</th>
                      </tr>
                    </thead>
                    <tbody>
                      {itemsRemito.map((it, idx) => (
                        <tr key={`${it.producto_id}-${idx}`} className="border-t">
                          <td className="p-2.5">
                            <p className="font-medium text-gray-800">{it.descripcion}</p>
                            <p className="text-xs text-gray-500">{it.codigo_barras}</p>
                          </td>
                          <td className="p-2.5">
                            <input
                              type="number"
                              min="1"
                              step="1"
                              required
                              value={it.cantidad}
                              onChange={(e) => {
                                const val = e.target.value;
                                setItemsRemito((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, cantidad: val } : row))
                                );
                              }}
                              className="w-full px-2 py-1 border rounded"
                            />
                          </td>
                          <td className="p-2.5">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={it.precio_costo_unitario}
                              onChange={(e) => {
                                const val = e.target.value;
                                setItemsRemito((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, precio_costo_unitario: val } : row
                                  )
                                );
                              }}
                              className="w-full px-2 py-1 border rounded"
                            />
                          </td>
                          <td className="p-2.5">
                            <input
                              type="text"
                              placeholder="Lote"
                              value={it.numero_lote}
                              onChange={(e) => {
                                const val = e.target.value;
                                setItemsRemito((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, numero_lote: val } : row))
                                );
                              }}
                              className="w-full px-2 py-1 border rounded"
                            />
                          </td>
                          <td className="p-2.5">
                            <input
                              type="date"
                              value={it.fecha_vencimiento}
                              onChange={(e) => {
                                const val = e.target.value;
                                setItemsRemito((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, fecha_vencimiento: val } : row
                                  )
                                );
                              }}
                              className="w-full px-2 py-1 border rounded"
                            />
                          </td>
                          <td className="p-2.5 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setItemsRemito((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-red-600 hover:underline text-xs cursor-pointer"
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={guardandoRemito || itemsRemito.length === 0}
                  className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold px-5 py-2.5 rounded-lg cursor-pointer"
                >
                  {guardandoRemito ? 'Registrando Remito...' : 'Confirmar Ingreso de Remito'}
                </button>
              </div>
            </form>

            {comprasRecientes.length > 0 && (
              <div className="border-t pt-4">
                <h3 className="text-sm font-bold text-gray-700 mb-2">Últimos remitos registrados</h3>
                <div className="divide-y border rounded-lg text-sm">
                  {comprasRecientes.map((c) => (
                    <div key={c.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-gray-800">
                          #{c.id} · {c.proveedor}
                        </span>
                        {c.numero_comprobante && (
                          <span className="text-xs text-gray-500 ml-2">
                            Comp: {c.numero_comprobante}
                          </span>
                        )}
                        <span className="text-xs text-gray-400 ml-2">
                          ({formatearFechaCorta(c.fecha_comprobante)} · {c.cantidad_renglones} ítems)
                        </span>
                      </div>
                      <span className="font-bold text-indigo-700">
                        ${Number(c.total_compra || 0).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Panel de Lista de Faltantes */}
        {mostrarFaltantes && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-800">📋 Lista de Faltantes / Pedido a Droguería</h2>
              <button
                type="button"
                onClick={cargarFaltantes}
                disabled={cargandoFaltantes}
                className="text-sm bg-gray-100 hover:bg-gray-200 border px-3 py-1.5 rounded-lg text-gray-700 cursor-pointer"
              >
                {cargandoFaltantes ? 'Actualizando...' : 'Actualizar'}
              </button>
            </div>

            <form onSubmit={handleAgregarFaltanteManual} className="flex flex-wrap items-end gap-2 mb-5 p-3 rounded-lg bg-orange-50/70 border border-orange-200">
              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs font-semibold text-gray-700 mb-1">Producto</label>
                <select
                  value={productoFaltanteId}
                  onChange={(e) => setProductoFaltanteId(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm bg-white"
                >
                  <option value="">Seleccionar producto buscado...</option>
                  {productos.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.descripcion} (Stock: {p.stock_actual})
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-28">
                <label className="block text-xs font-semibold text-gray-700 mb-1">Cant. pedir</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={cantidadFaltante}
                  onChange={(e) => setCantidadFaltante(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm bg-white"
                />
              </div>
              <div className="flex-1 min-w-[160px]">
                <label className="block text-xs font-semibold text-gray-700 mb-1">Nota (Opcional)</label>
                <input
                  type="text"
                  placeholder="Ej: Pidió paciente por la tarde"
                  value={notaFaltante}
                  onChange={(e) => setNotaFaltante(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm bg-white"
                />
              </div>
              <button
                type="submit"
                className="bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium px-4 py-2 rounded-lg cursor-pointer"
              >
                + Anotar Faltante
              </button>
            </form>

            {faltantesRegistrados.length > 0 && (
              <div className="mb-5">
                <h3 className="text-sm font-bold text-gray-700 mb-2">Faltantes registrados</h3>
                <div className="divide-y border rounded-lg text-sm">
                  {faltantesRegistrados.map((f) => (
                    <div key={f.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-gray-800">
                          {f.descripcion}{' '}
                          <span
                            className={`ml-1.5 text-xs px-2 py-0.5 rounded-full font-semibold ${
                              f.estado === 'PEDIDO'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {f.estado}
                          </span>
                        </p>
                        <p className="text-xs text-gray-500">
                          Pedir: <strong>{f.cantidad_sugerida} un.</strong> · Stock actual: {f.stock_actual} · Motivo: {f.motivo}
                          {f.nota ? ` · Nota: ${f.nota}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {f.estado === 'PENDIENTE' && (
                          <button
                            type="button"
                            onClick={() => handleCambiarEstadoFaltante(f.id, 'PEDIDO')}
                            className="text-xs bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2.5 py-1 rounded cursor-pointer"
                          >
                            Marcar Pedido
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCambiarEstadoFaltante(f.id, 'RESUELTO')}
                          className="text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded cursor-pointer"
                        >
                          Resuelto
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h3 className="text-sm font-bold text-gray-700 mb-2">
                Productos con stock bajo o en cero ({faltantesSugeridos.length})
              </h3>
              {faltantesSugeridos.length === 0 ? (
                <p className="text-sm text-gray-400">No hay productos adicionales en stock crítico.</p>
              ) : (
                <div className="divide-y border rounded-lg text-sm">
                  {faltantesSugeridos.map((sug) => (
                    <div key={sug.producto_id} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-medium text-gray-800">{sug.descripcion}</span>
                        <span className="text-xs text-gray-500 ml-2">
                          Stock: {sug.stock_actual} / Mín: {sug.stock_minimo} · Sugerido: {sug.cantidad_sugerida} un.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRegistrarSugeridoComoFaltante(sug)}
                        className="text-xs bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 px-2.5 py-1 rounded cursor-pointer"
                      >
                        + Pasar a Lista
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Panel de Cierre de Caja / Turnos */}
        {mostrarCierreCaja && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-800">🔐 Cierre de Caja / Turnos</h2>
              <button
                type="button"
                onClick={cargarDatosCierreCaja}
                className="text-sm bg-gray-100 hover:bg-gray-200 border px-3 py-1.5 rounded-lg text-gray-700 cursor-pointer"
              >
                Actualizar período
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
              <div className="p-3 rounded-lg bg-slate-50 border">
                <span className="text-xs text-gray-500 block">
                  Ventas período ({resumenPeriodoCaja.cantidad_ventas})
                </span>
                <span className="text-lg font-bold text-gray-800">
                  ${Number(resumenPeriodoCaja.total_cobrado_paciente || 0).toFixed(2)}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                <span className="text-xs text-emerald-700 block">Ventas en efectivo</span>
                <span className="text-lg font-bold text-emerald-800">
                  ${Number(resumenPeriodoCaja.ventas_efectivo || 0).toFixed(2)}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-purple-50 border border-purple-200">
                <span className="text-xs text-purple-700 block">Efectivo esperado</span>
                <span className="text-lg font-bold text-purple-900">
                  ${efectivoEsperadoCalculado.toFixed(2)}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200">
                <span className="text-xs text-indigo-700 block">Obras sociales período</span>
                <span className="text-lg font-bold text-indigo-800">
                  ${Number(resumenPeriodoCaja.total_obra_social || 0).toFixed(2)}
                </span>
              </div>
            </div>

            <form onSubmit={handleConfirmarCierreCaja} className="space-y-4 mb-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Turno</label>
                  <select
                    value={turnoCierre}
                    onChange={(e) => setTurnoCierre(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm bg-white"
                  >
                    <option value="GENERAL">General / Día</option>
                    <option value="MANANA">Mañana</option>
                    <option value="TARDE">Tarde</option>
                    <option value="NOCHE">Noche</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Efectivo inicial ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={efectivoInicial}
                    onChange={(e) => setEfectivoInicial(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Efectivo contado ($) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder={efectivoEsperadoCalculado.toFixed(2)}
                    value={efectivoContado}
                    onChange={(e) => setEfectivoContado(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Observaciones del cierre (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Retiro para caja fuerte, cambio chico, etc."
                    value={observacionesCierre}
                    onChange={(e) => setObservacionesCierre(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  {diferenciaCalculada !== null && (
                    <span
                      className={`text-xs font-bold px-2.5 py-1.5 rounded border ${
                        diferenciaCalculada === 0
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : diferenciaCalculada > 0
                          ? 'bg-blue-50 text-blue-800 border-blue-200'
                          : 'bg-red-50 text-red-700 border-red-200'
                      }`}
                    >
                      Dif: ${diferenciaCalculada.toFixed(2)}
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={guardandoCierre}
                    className="ml-auto bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-sm font-semibold px-4 py-2.5 rounded-lg cursor-pointer"
                  >
                    {guardandoCierre ? 'Cerrando...' : 'Registrar Cierre'}
                  </button>
                </div>
              </div>
            </form>

            {cierresPrevios.length > 0 && (
              <div className="border-t pt-4">
                <h3 className="text-sm font-bold text-gray-700 mb-2">Cierres registrados</h3>
                <div className="divide-y border rounded-lg text-sm">
                  {cierresPrevios.map((c) => (
                    <div key={c.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-gray-800">
                          Cierre #{c.id} · {c.turno}
                        </span>
                        <span className="text-xs text-gray-500 ml-2">
                          ({formatearFechaCorta(c.fecha_cierre)} · {c.cantidad_ventas} ventas)
                        </span>
                        {c.observaciones && (
                          <span className="text-xs text-gray-400 ml-2">· {c.observaciones}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-gray-600">
                          Contado: ${Number(c.efectivo_contado).toFixed(2)}
                        </span>
                        <span
                          className={`font-bold text-xs px-2 py-0.5 rounded ${
                            Number(c.diferencia_efectivo) === 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          Dif: ${Number(c.diferencia_efectivo).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Panel de Lotes y Vencimientos */}
        {mostrarVencimientos && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-xl font-bold text-gray-800">⏳ Vencimientos y Lotes Próximos</h2>
              <div className="flex items-center gap-2">
                <select
                  value={diasVencimiento}
                  onChange={(e) => {
                    const nuevoDias = e.target.value;
                    setDiasVencimiento(nuevoDias);
                    cargarVencimientos(nuevoDias);
                  }}
                  className="px-3 py-1.5 border rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  <option value="30">Próximos 30 días</option>
                  <option value="60">Próximos 60 días</option>
                  <option value="90">Próximos 90 días</option>
                  <option value="180">Próximos 180 días</option>
                </select>
                <button
                  type="button"
                  onClick={() => cargarVencimientos()}
                  disabled={cargandoVencimientos}
                  className="text-sm bg-gray-100 hover:bg-gray-200 border px-3 py-1.5 rounded-lg text-gray-700 cursor-pointer"
                >
                  {cargandoVencimientos ? 'Actualizando...' : 'Actualizar'}
                </button>
              </div>
            </div>

            {lotesVencimiento.length === 0 ? (
              <p className="text-sm text-gray-400">
                No hay lotes vencidos ni por vencer dentro de los próximos {diasVencimiento} días.
              </p>
            ) : (
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-rose-50 text-rose-900 text-sm">
                      <th className="p-3">Producto</th>
                      <th className="p-3">Lote</th>
                      <th className="p-3 text-center">Vencimiento</th>
                      <th className="p-3 text-center">Unidades</th>
                      <th className="p-3 text-center">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lotesVencimiento.map((lote) => {
                      const estaVencido = lote.estado_vencimiento === 'VENCIDO';
                      return (
                        <tr key={lote.id} className="border-t text-sm">
                          <td className="p-3">
                            <p className="font-medium text-gray-800">{lote.descripcion}</p>
                            <p className="text-xs text-gray-500">
                              Cod: {lote.codigo_barras} · {lote.tipo_producto}
                            </p>
                          </td>
                          <td className="p-3 text-gray-600 font-mono text-xs">
                            {lote.numero_lote || 'Sin lote'}
                          </td>
                          <td className="p-3 text-center font-medium text-gray-800">
                            {formatearFechaCorta(lote.fecha_vencimiento)}
                          </td>
                          <td className="p-3 text-center font-semibold text-gray-800">
                            {lote.cantidad} un.
                          </td>
                          <td className="p-3 text-center">
                            {estaVencido ? (
                              <span className="inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full bg-red-100 text-red-700">
                                Vencido ({Math.abs(lote.dias_restantes)}d)
                              </span>
                            ) : (
                              <span className="inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-100 text-amber-800">
                                En {lote.dias_restantes} días
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Carrito / Ticket de Venta */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-xl font-bold text-gray-800">🧾 Carrito de Venta</h2>
            <div className="flex items-center gap-3">
              {carrito.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCarrito([]);
                    setPagaCon('');
                  }}
                  className="text-sm text-gray-500 hover:text-red-600 cursor-pointer"
                >
                  Vaciar carrito
                </button>
              )}
            </div>
          </div>

          {/* Cliente habitual + Selector de Obra Social / Receta */}
          <div className="space-y-3 mb-4 p-3 rounded-lg bg-slate-50 border">
            <div className="flex flex-wrap items-end gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <label htmlFor="buscarCliente" className="block text-xs font-semibold text-gray-700 mb-1">
                  Cliente habitual (Opcional)
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="buscarCliente"
                    type="text"
                    placeholder="Buscar por nombre o DNI..."
                    value={busquedaCliente}
                    onFocus={() => setMostrarDropdownClientes(true)}
                    onBlur={() => setTimeout(() => setMostrarDropdownClientes(false), 180)}
                    onChange={(e) => {
                      setBusquedaCliente(e.target.value);
                      if (clienteSeleccionado) setClienteSeleccionado(null);
                      setMostrarDropdownClientes(true);
                    }}
                    className="w-full px-3 py-2 border rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {clienteSeleccionado && (
                    <button
                      type="button"
                      onClick={limpiarClienteSeleccionado}
                      title="Quitar cliente seleccionado"
                      className="px-2.5 py-2 border rounded-lg text-xs text-gray-600 hover:bg-gray-100 bg-white cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {mostrarDropdownClientes && clientesSugeridos.length > 0 && (
                  <div className="absolute z-30 mt-1 w-full bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto divide-y">
                    {clientesSugeridos.map((cli) => (
                      <button
                        key={cli.id}
                        type="button"
                        onMouseDown={() => seleccionarCliente(cli)}
                        className="w-full text-left px-3 py-2 hover:bg-blue-50 flex items-center justify-between gap-2 text-sm cursor-pointer"
                      >
                        <div>
                          <span className="font-medium text-gray-800">{cli.nombre_completo}</span>
                          {cli.dni && (
                            <span className="text-xs text-gray-500 ml-2">DNI: {cli.dni}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {Number(cli.saldo_cuenta_corriente ?? 0) !== 0 && (
                            <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                              CC: ${Number(cli.saldo_cuenta_corriente).toFixed(2)}
                            </span>
                          )}
                          {cli.obra_social_nombre && (
                            <span className="text-xs px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-medium">
                              {cli.obra_social_nombre}
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setMostrarModalCliente(true)}
                className="px-3.5 py-2 rounded-lg text-sm font-medium bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 cursor-pointer"
              >
                + Nuevo Cliente
              </button>
            </div>

            {clienteSeleccionado && (
              <div className="text-xs text-blue-900 bg-blue-50/80 border border-blue-200 rounded px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Cliente: <strong>{clienteSeleccionado.nombre_completo}</strong>
                  {clienteSeleccionado.dni ? ` · DNI ${clienteSeleccionado.dni}` : ''}
                  {clienteSeleccionado.telefono ? ` · Tel ${clienteSeleccionado.telefono}` : ''}
                  {clienteSeleccionado.saldo_cuenta_corriente !== undefined && (
                    <strong className="ml-2 text-amber-900">
                      · Saldo CC: ${Number(clienteSeleccionado.saldo_cuenta_corriente).toFixed(2)}
                    </strong>
                  )}
                </span>
                {clienteSeleccionado.notas && (
                  <span className="text-blue-700">Nota: {clienteSeleccionado.notas}</span>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="obraSocial" className="block text-xs font-semibold text-gray-700 mb-1">
                  Cobertura / Obra Social
                </label>
                <select
                  id="obraSocial"
                  value={obraSocialId}
                  onChange={(e) => {
                    setObraSocialId(e.target.value);
                    if (!e.target.value) {
                      setNumeroAfiliado('');
                      setNumeroReceta('');
                    }
                  }}
                  className="w-full px-3 py-2 border rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Particular (Sin Obra Social)</option>
                  {obrasSociales.map((os) => (
                    <option key={os.id} value={String(os.id)}>
                      {os.nombre} ({Number(os.porcentaje_cobertura_default)}% en med.)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="nroAfiliado" className="block text-xs font-semibold text-gray-700 mb-1">
                  N° Afiliado (Opcional)
                </label>
                <input
                  id="nroAfiliado"
                  type="text"
                  disabled={!obraSocialSeleccionada}
                  placeholder={obraSocialSeleccionada ? 'Ej: 12345678/00' : 'Seleccioná una obra social'}
                  value={numeroAfiliado}
                  onChange={(e) => setNumeroAfiliado(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm bg-white disabled:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label htmlFor="nroReceta" className="block text-xs font-semibold text-gray-700 mb-1">
                  N° Receta (Opcional)
                </label>
                <input
                  id="nroReceta"
                  type="text"
                  disabled={!obraSocialSeleccionada}
                  placeholder={obraSocialSeleccionada ? 'Ej: REC-987654' : 'Seleccioná una obra social'}
                  value={numeroReceta}
                  onChange={(e) => setNumeroReceta(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm bg-white disabled:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {mensajeVenta && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex flex-wrap items-center justify-between gap-2">
              <span>{mensajeVenta}</span>
              {ventaTicket && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="text-xs bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 px-3 py-1 rounded font-semibold cursor-pointer"
                >
                  🖨️ Imprimir Ticket
                </button>
              )}
            </div>
          )}

          {desgloseCarrito.length === 0 ? (
            <p className="text-sm text-gray-400 py-4">
              Escaneá un código de barras o buscá un producto para sumarlo al ticket.
            </p>
          ) : (
            <>
              <div className="divide-y border rounded-lg px-4 mb-4">
                {desgloseCarrito.map((item) => (
                  <div
                    key={item.producto_id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-medium text-gray-800">
                        {item.descripcion}{' '}
                        {item.pctCobertura > 0 && (
                          <span className="ml-1.5 text-xs px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-semibold">
                            Cubre {item.pctCobertura}%
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-gray-500">
                        Cod: {item.codigo_barras} · {item.tipo_producto} · Unitario: ${item.precio_unitario.toFixed(2)} · Disp: {item.stock_disponible}
                        {item.cubierto > 0 && (
                          <span className="text-indigo-700 font-medium">
                            {' '}· OS: -${item.cubierto.toFixed(2)} · Paciente: ${item.aPagarPaciente.toFixed(2)}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => cambiarCantidad(item.producto_id, -1)}
                        className="w-7 h-7 rounded border text-gray-700 hover:bg-gray-100 font-bold cursor-pointer"
                      >
                        -
                      </button>
                      <span className="w-6 text-center text-sm font-semibold">
                        {item.cantidad}
                      </span>
                      <button
                        type="button"
                        onClick={() => cambiarCantidad(item.producto_id, 1)}
                        className="w-7 h-7 rounded border text-gray-700 hover:bg-gray-100 font-bold cursor-pointer"
                      >
                        +
                      </button>
                      <span className="w-24 text-right font-semibold text-gray-800">
                        ${item.aPagarPaciente.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => quitarDelCarrito(item.producto_id)}
                        className="ml-2 text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-end justify-between gap-4 pt-2">
                <div className="flex flex-wrap items-end gap-4">
                  <div>
                    <label htmlFor="medioPago" className="block text-sm font-medium text-gray-700 mb-1">
                      Medio de pago
                    </label>
                    <select
                      id="medioPago"
                      value={medioPago}
                      onChange={(e) => {
                        setMedioPago(e.target.value);
                        if (e.target.value !== 'EFECTIVO') setPagaCon('');
                      }}
                      className="px-3 py-2 border rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="EFECTIVO">Efectivo</option>
                      <option value="TRANSFERENCIA">Transferencia</option>
                      <option value="DEBITO">Débito</option>
                      <option value="CREDITO">Crédito</option>
                      <option value="QR_MP">QR / Mercado Pago</option>
                      <option value="CUENTA_CORRIENTE">Cuenta Corriente</option>
                    </select>
                  </div>

                  {medioPago === 'EFECTIVO' && (
                    <div className="flex items-end gap-3">
                      <div>
                        <label htmlFor="pagaCon" className="block text-sm font-medium text-gray-700 mb-1">
                          Paga con ($)
                        </label>
                        <input
                          id="pagaCon"
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder={totalPacienteCarrito.toFixed(2)}
                          value={pagaCon}
                          onChange={(e) => setPagaCon(e.target.value)}
                          className="w-36 px-3 py-2 border rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>

                      {tieneMontoPagado && (
                        <div className="pb-1">
                          {vuelto !== null && vuelto >= 0 ? (
                            <span className="inline-block px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-sm font-bold">
                              Vuelto: ${vuelto.toFixed(2)}
                            </span>
                          ) : (
                            <span className="inline-block px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                              Faltan ${Math.abs(vuelto ?? 0).toFixed(2)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-5">
                  {totalObraSocialCarrito > 0 && (
                    <div className="text-right">
                      <span className="text-xs text-gray-500 block">
                        Bruto: ${totalVenta.toFixed(2)} · Cubre OS
                      </span>
                      <span className="text-base font-bold text-indigo-700">
                        -${totalObraSocialCarrito.toFixed(2)}
                      </span>
                    </div>
                  )}

                  <div className="text-right">
                    <span className="text-sm text-gray-500 block">
                      {totalObraSocialCarrito > 0 ? 'Coseguro a cobrar' : 'Total a cobrar'}
                    </span>
                    <span className="text-2xl font-bold text-emerald-700">
                      ${totalPacienteCarrito.toFixed(2)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmarVenta}
                    disabled={cobrando}
                    className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold px-6 py-3 rounded-lg transition cursor-pointer"
                  >
                    {cobrando ? 'Registrando...' : 'Confirmar Venta'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Caja y Ventas del Día */}
        {mostrarCaja && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-800">📊 Caja y Ventas del Día</h2>
              <button
                type="button"
                onClick={cargarCajaYVentas}
                disabled={cargandoCaja}
                className="text-sm bg-gray-100 hover:bg-gray-200 border px-3 py-1.5 rounded-lg text-gray-700 cursor-pointer"
              >
                {cargandoCaja ? 'Actualizando...' : 'Actualizar'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                <span className="text-xs text-emerald-700 block">
                  Cobrado en caja ({totalCajaDia.cantidad_ventas} ventas)
                </span>
                <span className="text-lg font-bold text-emerald-800">
                  ${Number(totalCajaDia.total_general || 0).toFixed(2)}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200">
                <span className="text-xs text-indigo-700 block">
                  A cargo Obras Sociales
                </span>
                <span className="text-lg font-bold text-indigo-800">
                  ${Number(totalCajaDia.total_obra_social || 0).toFixed(2)}
                </span>
              </div>

              {resumenMedios.map((m) => (
                <div key={m.metodo_pago} className="p-3 rounded-lg bg-gray-50 border">
                  <span className="text-xs text-gray-500 block">
                    {m.metodo_pago} ({m.cantidad_ventas})
                  </span>
                  <span className="text-lg font-bold text-gray-800">
                    ${Number(m.total_cobrado || 0).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            {ventasHoy.length === 0 ? (
              <p className="text-sm text-gray-400">Todavía no hay ventas registradas hoy.</p>
            ) : (
              <div className="divide-y border rounded-lg">
                {ventasHoy.map((v) => {
                  const abierta = ventaExpandidaId === v.id;
                  const anulada = String(v.estado || '').toUpperCase() === 'ANULADA';
                  const cobradoPaciente = Number(v.monto_paciente ?? v.total);
                  const cubiertoOs = Number(v.monto_obra_social ?? 0);
                  return (
                    <div key={v.id} className={`p-3 ${anulada ? 'bg-red-50/40 opacity-75' : ''}`}>
                      <div
                        onClick={() => setVentaExpandidaId(abierta ? null : v.id)}
                        className="flex flex-wrap items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-bold text-gray-800">Venta #{v.id}</span>
                          {anulada && (
                            <span className="text-xs px-2 py-0.5 rounded bg-red-100 text-red-800 font-semibold">
                              ANULADA / DEVUELTA
                            </span>
                          )}
                          <span className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-medium">
                            {v.metodo_pago}
                          </span>
                          {v.cliente_nombre && (
                            <span className="text-xs px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-medium">
                              {v.cliente_nombre}
                            </span>
                          )}
                          {v.obra_social_nombre && (
                            <span className="text-xs px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-medium">
                              {v.obra_social_nombre}
                            </span>
                          )}
                          <span className="text-xs text-gray-500">
                            {new Date(v.fecha_venta).toLocaleTimeString('es-AR', {
                              timeZone: 'America/Argentina/Cordoba',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5">
                          {cubiertoOs > 0 && (
                            <span className="text-xs font-semibold text-indigo-700">
                              OS: ${cubiertoOs.toFixed(2)}
                            </span>
                          )}
                          <span className="font-bold text-emerald-700">
                            ${cobradoPaciente.toFixed(2)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setVentaTicket(v);
                              setTimeout(() => window.print(), 60);
                            }}
                            className="text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 border px-2 py-0.5 rounded cursor-pointer"
                          >
                            Ticket
                          </button>
                          {!anulada && (
                            <button
                              type="button"
                              disabled={devolviendoVentaId === v.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAnularDevolverVenta(v);
                              }}
                              className="text-xs bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-2 py-0.5 rounded cursor-pointer disabled:opacity-50"
                            >
                              {devolviendoVentaId === v.id ? 'Devolviendo...' : 'Anular / Devolver'}
                            </button>
                          )}
                          <span className="text-xs text-blue-600">
                            {abierta ? 'Ocultar' : `Ítems (${v.items.length})`}
                          </span>
                        </div>
                      </div>

                      {abierta && (
                        <div className="mt-3 pt-3 border-t bg-gray-50 rounded p-2.5 space-y-1 text-sm">
                          {(v.cliente_nombre || v.numero_afiliado || v.numero_receta || v.cae) && (
                            <p className="text-xs text-gray-600 pb-1">
                              {v.cliente_nombre && <span>Cliente: <strong>{v.cliente_nombre}</strong> · </span>}
                              {v.numero_afiliado && <span>Afiliado: <strong>{v.numero_afiliado}</strong> · </span>}
                              {v.numero_receta && <span>Receta: <strong>{v.numero_receta}</strong> · </span>}
                              {v.cae && <span>CAE: <strong>{v.cae}</strong></span>}
                            </p>
                          )}
                          {v.items.map((it) => (
                            <div key={it.id} className="flex justify-between text-gray-700">
                              <span>
                                {it.cantidad}x {it.descripcion || `Producto #${it.producto_id}`}
                                {Number(it.porcentaje_cobertura ?? 0) > 0 && (
                                  <span className="text-xs text-indigo-700 ml-1">
                                    ({Number(it.porcentaje_cobertura)}% OS)
                                  </span>
                                )}
                              </span>
                              <span className="font-medium">
                                ${Number(it.monto_paciente ?? it.subtotal).toFixed(2)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal de Ingreso de Stock y Vencimiento / Lote */}
      {productoIngresoStock && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h2 className="text-xl font-bold text-gray-800">Ingreso / Ajuste de Stock</h2>
                <p className="text-xs text-gray-500">
                  {productoIngresoStock.descripcion} · Actual: {productoIngresoStock.stock_actual} un.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProductoIngresoStock(null)}
                className="text-gray-400 hover:text-gray-600 text-xl font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleGuardarIngresoStock} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Cantidad a ingresar / ajustar *
                </label>
                <input
                  type="number"
                  step="1"
                  required
                  value={formStock.cantidad}
                  onChange={(e) => setFormStock({ ...formStock, cantidad: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-400 mt-1">
                  Podés usar números negativos (ej: -2) para ajuste de inventario sin vencimiento.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Vencimiento (Opcional)
                  </label>
                  <input
                    type="date"
                    value={formStock.fecha_vencimiento}
                    onChange={(e) => setFormStock({ ...formStock, fecha_vencimiento: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    N° Lote (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: L2027A"
                    value={formStock.numero_lote}
                    onChange={(e) => setFormStock({ ...formStock, numero_lote: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setProductoIngresoStock(null)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoStock}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg font-medium transition disabled:opacity-50 cursor-pointer"
                >
                  {guardandoStock ? 'Guardando...' : 'Guardar Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Alta Rápida de Cliente */}
      {mostrarModalCliente && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-gray-800">Nuevo Cliente Habitual</h2>
              <button
                type="button"
                onClick={() => setMostrarModalCliente(false)}
                className="text-gray-400 hover:text-gray-600 text-xl font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCrearCliente} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nombre y Apellido *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Juan Pérez"
                  value={nuevoCliente.nombre_completo}
                  onChange={(e) => setNuevoCliente({ ...nuevoCliente, nombre_completo: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">DNI</label>
                  <input
                    type="text"
                    placeholder="Ej: 30123456"
                    value={nuevoCliente.dni}
                    onChange={(e) => setNuevoCliente({ ...nuevoCliente, dni: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Teléfono</label>
                  <input
                    type="text"
                    placeholder="Ej: 351..."
                    value={nuevoCliente.telefono}
                    onChange={(e) => setNuevoCliente({ ...nuevoCliente, telefono: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Obra Social habitual</label>
                  <select
                    value={nuevoCliente.obra_social_id}
                    onChange={(e) => setNuevoCliente({ ...nuevoCliente, obra_social_id: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Sin Obra Social</option>
                    {obrasSociales.map((os) => (
                      <option key={os.id} value={String(os.id)}>
                        {os.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">N° Afiliado</label>
                  <input
                    type="text"
                    placeholder="Ej: 12345678/00"
                    value={nuevoCliente.numero_afiliado}
                    onChange={(e) => setNuevoCliente({ ...nuevoCliente, numero_afiliado: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notas (Opcional)</label>
                <input
                  type="text"
                  placeholder="Ej: Retira medicación mensual, alergias, etc."
                  value={nuevoCliente.notas}
                  onChange={(e) => setNuevoCliente({ ...nuevoCliente, notas: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setMostrarModalCliente(false)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoCliente}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg font-medium transition disabled:opacity-50 cursor-pointer"
                >
                  {guardandoCliente ? 'Guardando...' : 'Guardar y Seleccionar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Actualización Masiva / Listas + Previsualización */}
      {mostrarMasivo && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-gray-800">Actualización Masiva de Precios</h2>
              <button
                type="button"
                onClick={() => {
                  setMostrarMasivo(false);
                  setPreviewLista(null);
                }}
                className="text-gray-400 hover:text-gray-600 text-xl font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex gap-2 mb-4">
              <button
                type="button"
                onClick={() => {
                  setModoMasivo('PORCENTAJE');
                  setPreviewLista(null);
                }}
                className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium border cursor-pointer ${
                  modoMasivo === 'PORCENTAJE'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-gray-50 text-gray-700'
                }`}
              >
                Por % y Rubro
              </button>
              <button
                type="button"
                onClick={() => setModoMasivo('LISTA')}
                className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium border cursor-pointer ${
                  modoMasivo === 'LISTA'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-gray-50 text-gray-700'
                }`}
              >
                Pegar Lista (Códigos)
              </button>
            </div>

            <form onSubmit={handleAplicarMasivo} className="space-y-4">
              {modoMasivo === 'PORCENTAJE' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Rubro</label>
                    <select
                      value={rubroMasivo}
                      onChange={(e) => setRubroMasivo(e.target.value)}
                      className="w-full px-3 py-2 border rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    >
                      <option value="TODOS">Todos los productos</option>
                      <option value="PERFUMERIA">Perfumería</option>
                      <option value="MEDICAMENTO">Medicamento</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Ajuste (%)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="Ej: 10 o -5"
                      value={porcentajeMasivo}
                      onChange={(e) => setPorcentajeMasivo(e.target.value)}
                      className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Una línea por producto: <span className="font-mono text-xs">codigo;precio_venta</span> o{' '}
                      <span className="font-mono text-xs">codigo;costo;precio_venta</span>
                    </label>
                    <textarea
                      rows={5}
                      required
                      placeholder={`7773787777;75000\n7791234567890;4500;6800`}
                      value={textoLista}
                      onChange={(e) => {
                        setTextoLista(e.target.value);
                        setPreviewLista(null);
                      }}
                      className="w-full px-3 py-2 border rounded-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div className="flex justify-between items-center">
                    <button
                      type="button"
                      onClick={handlePrevisualizarLista}
                      disabled={previsualizandoLista}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-800 border px-4 py-1.5 rounded-lg text-sm font-medium cursor-pointer"
                    >
                      {previsualizandoLista ? 'Previsualizando...' : 'Previsualizar Lista'}
                    </button>

                    {previewLista && (
                      <span className="text-xs text-gray-600">
                        Encontrados: <strong>{previewLista.encontrados}</strong> / {previewLista.total_filas}{' '}
                        · No encontrados: <strong>{previewLista.no_encontrados}</strong>
                      </span>
                    )}
                  </div>

                  {previewLista && (
                    <div className="border rounded-lg max-h-44 overflow-y-auto text-xs">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-gray-100 text-gray-700">
                            <th className="p-2">Código</th>
                            <th className="p-2">Producto</th>
                            <th className="p-2 text-right">Actual</th>
                            <th className="p-2 text-right">Nuevo</th>
                            <th className="p-2 text-right">Var %</th>
                          </tr>
                        </thead>
                        <tbody>
                          {previewLista.filas.map((f, idx) => (
                            <tr key={`${f.codigo_barras}-${idx}`} className="border-t">
                              <td className="p-2 font-mono">{f.codigo_barras}</td>
                              <td className="p-2">
                                {f.encontrado ? (
                                  f.descripcion
                                ) : (
                                  <span className="text-red-600 font-semibold">No encontrado</span>
                                )}
                              </td>
                              <td className="p-2 text-right">
                                {f.venta_actual !== null ? `$${Number(f.venta_actual).toFixed(2)}` : '-'}
                              </td>
                              <td className="p-2 text-right font-semibold">
                                {f.venta_nueva !== null ? `$${Number(f.venta_nueva).toFixed(2)}` : '-'}
                              </td>
                              <td className="p-2 text-right">
                                {f.variacion_pct !== null && f.variacion_pct !== undefined
                                  ? `${f.variacion_pct > 0 ? '+' : ''}${f.variacion_pct}%`
                                  : '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMostrarMasivo(false);
                    setPreviewLista(null);
                  }}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={aplicandoMasivo}
                  className="bg-amber-600 hover:bg-amber-700 text-white px-5 py-2 rounded-lg font-medium transition disabled:opacity-50 cursor-pointer"
                >
                  {aplicandoMasivo ? 'Aplicando...' : 'Aplicar Actualización'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Edición de Precio */}
      {productoEditPrecio && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h2 className="text-xl font-bold text-gray-800">Editar Precio</h2>
                <p className="text-xs text-gray-500">{productoEditPrecio.descripcion}</p>
              </div>
              <button
                type="button"
                onClick={() => setProductoEditPrecio(null)}
                className="text-gray-400 hover:text-gray-600 text-xl font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleGuardarPrecio} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Costo ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formPrecio.precio_costo}
                    onChange={(e) => setFormPrecio({ ...formPrecio, precio_costo: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">IVA (%)</label>
                  <select
                    value={formPrecio.alicuota_iva}
                    onChange={(e) => setFormPrecio({ ...formPrecio, alicuota_iva: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="21.00">21%</option>
                    <option value="0.00">0% (Exento)</option>
                    <option value="10.50">10.5%</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Precio Venta *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formPrecio.precio_venta}
                    onChange={(e) => setFormPrecio({ ...formPrecio, precio_venta: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              {margenFormPrecio !== null && (
                <div className="text-xs px-3 py-2 rounded bg-slate-50 border flex justify-between items-center">
                  <span className="text-gray-600">Margen bruto estimado:</span>
                  <strong
                    className={
                      margenFormPrecio < 0
                        ? 'text-red-700'
                        : margenFormPrecio < 15
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }
                  >
                    {margenFormPrecio.toFixed(2)}%
                  </strong>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setProductoEditPrecio(null)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoPrecio}
                  className="bg-amber-600 hover:bg-amber-700 text-white px-5 py-2 rounded-lg font-medium transition disabled:opacity-50 cursor-pointer"
                >
                  {guardandoPrecio ? 'Guardando...' : 'Guardar Precio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Alta de Producto */}
      {mostrarModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-gray-800">Alta Rápida de Producto</h2>
              <button
                onClick={() => setMostrarModal(false)}
                className="text-gray-400 hover:text-gray-600 text-xl font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCrearProducto} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Código de Barras *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: 7791234567890"
                  value={nuevoProducto.codigo_barras}
                  onChange={(e) => setNuevoProducto({ ...nuevoProducto, codigo_barras: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Tipo *</label>
                  <select
                    value={nuevoProducto.tipo_producto}
                    onChange={(e) => setNuevoProducto({ ...nuevoProducto, tipo_producto: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="PERFUMERIA">Perfumería</option>
                    <option value="MEDICAMENTO">Medicamento</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Troquel (Opcional)</label>
                  <input
                    type="text"
                    placeholder="Solo medicamentos"
                    value={nuevoProducto.troquel}
                    onChange={(e) => setNuevoProducto({ ...nuevoProducto, troquel: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Descripción *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Ibuprofeno 600mg x 20 comp"
                  value={nuevoProducto.descripcion}
                  onChange={(e) => setNuevoProducto({ ...nuevoProducto, descripcion: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Costo ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={nuevoProducto.precio_costo}
                    onChange={(e) => setNuevoProducto({ ...nuevoProducto, precio_costo: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">IVA (%)</label>
                  <select
                    value={nuevoProducto.alicuota_iva}
                    onChange={(e) => setNuevoProducto({ ...nuevoProducto, alicuota_iva: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="21.00">21%</option>
                    <option value="0.00">0% (Exento)</option>
                    <option value="10.50">10.5%</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Precio Venta *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={nuevoProducto.precio_venta}
                    onChange={(e) => setNuevoProducto({ ...nuevoProducto, precio_venta: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Stock Inicial</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={nuevoProducto.stock_actual}
                    onChange={(e) => setNuevoProducto({ ...nuevoProducto, stock_actual: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Stock Mínimo (Alerta)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={nuevoProducto.stock_minimo}
                    onChange={(e) => setNuevoProducto({ ...nuevoProducto, stock_minimo: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setMostrarModal(false)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  className="bg-emerald-600 text-white px-5 py-2 rounded-lg font-medium hover:bg-emerald-700 transition disabled:opacity-50 cursor-pointer"
                >
                  {guardando ? 'Guardando...' : 'Guardar Producto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Comprobante / Ticket Imprimible */}
      {ventaTicket && (
        <div
          id="ticket-imprimible"
          className="bg-white rounded-lg shadow-md max-w-sm mx-auto mt-6 p-5 border text-xs font-mono text-gray-800"
        >
          <div className="text-center border-b pb-2 mb-2">
            <p className="font-bold text-sm">FARMACIA</p>
            <p className="font-bold">COMPROBANTE DE VENTA #{ventaTicket.id}</p>
            <p className="text-gray-500">
              {new Date(ventaTicket.fecha_venta).toLocaleString('es-AR', {
                timeZone: 'America/Argentina/Cordoba'
              })}
            </p>
            <p className="mt-1">Pago: {ventaTicket.metodo_pago}</p>
            {ventaTicket.cliente_nombre && <p>Cliente: {ventaTicket.cliente_nombre}</p>}
            {ventaTicket.obra_social_nombre && <p>OS: {ventaTicket.obra_social_nombre}</p>}
            {ventaTicket.numero_afiliado && <p>Afiliado: {ventaTicket.numero_afiliado}</p>}
            {ventaTicket.cae && <p>CAE: {ventaTicket.cae}</p>}
          </div>

          <div className="space-y-1 border-b pb-2 mb-2">
            {ventaTicket.items.map((it, i) => (
              <div key={it.id ?? i} className="flex justify-between gap-2">
                <span className="truncate">
                  {it.cantidad}x {it.descripcion || `Prod #${it.producto_id}`}
                </span>
                <span>${Number(it.monto_paciente ?? it.subtotal).toFixed(2)}</span>
              </div>
            ))}
          </div>

          <div className="flex justify-between font-bold text-sm">
            <span>TOTAL COBRADO</span>
            <span>${Number(ventaTicket.monto_paciente ?? ventaTicket.total).toFixed(2)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;