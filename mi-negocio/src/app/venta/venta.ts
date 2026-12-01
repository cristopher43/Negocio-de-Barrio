import { Component, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { supabase } from '../supabase';
import { formatoMiles, soloNumero } from '../formato';
import { Escaner } from '../escaner/escaner';
import { UsuarioAvatarComponent } from '../usuario-avatar.component';
import { obtenerSesion, Sesion } from '../sesion';

type Producto = {
  id: string;
  nombre: string;
  marca: string;
  precio: number;
  tipoVenta: string;
  codigoBarra: string | null;
};

// monto: solo se usa en productos por monto de balanza (jamón, cecina)
type ItemCarrito = { producto: Producto; cantidad: number; monto: number | null };

type FormaPago =
  | 'efectivo'
  | 'tarjeta'
  | 'transferencia'
  | 'fiado';

type ClienteFiado = { id: string; nombre: string; telefono: string | null };
type ProductoMasVendido = { id: string; unidades: number };
type VentaCompletada = {
  id: string;
  total: number;
  medioPago: FormaPago;
  detalles: { nombre: string; cantidad: number; subtotal: number }[];
};


@Component({
  selector: 'app-venta',
  imports: [RouterLink, FormsModule, Escaner, UsuarioAvatarComponent],
  templateUrl: './venta.html',
  styleUrl: './venta.css',
})
export class Venta implements OnInit {
  mensaje = signal('Cargando productos...');
  productos = signal<Producto[]>([]);
  carrito = signal<ItemCarrito[]>([]);
  escaneando = signal(false);
  catalogoAbierto = signal(false);
  masVendidos = signal<ProductoMasVendido[]>([]);
  busqueda = '';
  sesion: Sesion | null = null;

  formato = formatoMiles;
  formaPago = signal<FormaPago | null>(null);
  clientesFiado = signal<ClienteFiado[]>([]);
  clienteFiadoId = '';
  clienteNuevo = false;
  nombreClienteNuevo = '';
  telefonoClienteNuevo = '';
  aceptaPrivacidadFiado = false;
  guardandoVenta = signal(false);
  ventaCompletada = signal<VentaCompletada | null>(null);
  private audioContext: AudioContext | null = null;

  get total(): number {
    return this.carrito().reduce((suma, item) => suma + this.subtotal(item), 0);
  }

  get resultados() {
    const texto = this.busqueda.trim().toLowerCase();
    if (!texto) return [];

    return this.productos().filter((p) =>
      `${p.marca} ${p.nombre}`.toLowerCase().includes(texto)
    );
  }

  private get productosFiltrados() {
    const texto = this.busqueda.trim().toLowerCase();
    if (!texto) return this.productos();
    return this.productos().filter((p) => `${p.marca} ${p.nombre}`.toLowerCase().includes(texto));
  }

  get productosDestacados(): Producto[] {
    return this.masVendidos()
      .slice(0, 5)
      .map((vendido) => this.productos().find((p) => p.id === vendido.id))
      .filter((p): p is Producto => !!p && this.productosFiltrados.some((coincide) => coincide.id === p.id));
  }

  get productosRestantes(): Producto[] {
    const idsDestacados = new Set(this.productosDestacados.map((p) => p.id));
    return this.productosFiltrados.filter((p) => !idsDestacados.has(p.id));
  }

  esPorMonto(producto: Producto): boolean {
    return producto.tipoVenta === 'valor';
  }

  // Por unidad: precio × cantidad. Por monto: lo que marcó la balanza.
  subtotal(item: ItemCarrito): number {
    if (this.esPorMonto(item.producto)) {
      return item.monto ?? 0;
    }
    return Math.round(item.producto.precio * item.cantidad);
  }

  async ngOnInit() {
    this.sesion = await obtenerSesion();
    if (!this.sesion) {
      this.mensaje.set('Inicia sesión para registrar una venta.');
      return;
    }

    const { data, error } = await supabase
      .from('producto')
      .select('id, nombre, precio, tipo_venta, codigo_barra, marca:marca(nombre)')
      .eq('id_negocio', this.sesion.idNegocio)
      .eq('estado_precio', 'activo')
      .eq('activo', true);

    if (error) {
      this.mensaje.set('No pude cargar los productos');
      return;
    }

    this.productos.set(
      (data ?? []).map((p) => ({
        id: p.id,
        nombre: p.nombre,
        marca: (p.marca as unknown as { nombre: string } | null)?.nombre ?? '',
        precio: Number(p.precio),
        tipoVenta: p.tipo_venta,
        codigoBarra: p.codigo_barra,
      }))
    );
    this.mensaje.set('Busca un producto o escanéalo para agregarlo');
    await this.cargarMasVendidos();
    await this.cargarClientesFiado();
  }

  async cargarMasVendidos() {
    if (!this.sesion) return;
    const desde = new Date();
    desde.setDate(desde.getDate() - 30);

    const { data: ventas, error: errorVentas } = await supabase
      .from('venta')
      .select('id')
      .eq('id_negocio', this.sesion.idNegocio)
      .eq('estado', 'confirmada')
      .gte('fecha', desde.toISOString())
      .order('fecha', { ascending: false })
      .limit(1000);
    if (errorVentas || !ventas?.length) return;

    const { data: detalles, error: errorDetalles } = await supabase
      .from('detalle_venta')
      .select('id_producto, cantidad')
      .in('id_venta', ventas.map((venta) => venta.id));
    if (errorDetalles || !detalles) return;

    const cantidades = new Map<string, number>();
    for (const detalle of detalles) {
      cantidades.set(
        detalle.id_producto,
        (cantidades.get(detalle.id_producto) ?? 0) + Number(detalle.cantidad)
      );
    }
    this.masVendidos.set(
      [...cantidades.entries()]
        .map(([id, unidades]) => ({ id, unidades }))
        .sort((a, b) => b.unidades - a.unidades)
    );
  }

  alternarCatalogo() {
    this.catalogoAbierto.update((abierto) => !abierto);
  }

  async cargarClientesFiado() {
    if (!this.sesion) return;
    const { data, error } = await supabase
      .from('cliente_fiado')
      .select('id, nombre, telefono')
      .eq('id_negocio', this.sesion.idNegocio)
      .eq('activo', true)
      .eq('consentimiento_privacidad', true)
      .order('nombre');

    if (error) {
      this.mensaje.set('No pude cargar los clientes de fiado.');
      return;
    }
    this.clientesFiado.set(data ?? []);
  }

  puedeGuardar(): boolean {
    if (!this.carrito().length || !this.formaPago() || this.guardandoVenta()) return false;
    if (this.carrito().some((item) => this.esPorMonto(item.producto) && !item.monto)) return false;
    if (this.formaPago() !== 'fiado') return true;
    if (this.clienteNuevo) return !!this.nombreClienteNuevo.trim() && this.aceptaPrivacidadFiado;
    return !!this.clienteFiadoId;
  }

  async registrarVenta() {
    if (!this.sesion || !this.puedeGuardar()) return;
    this.guardandoVenta.set(true);
    this.mensaje.set('Guardando venta...');

    const esFiado = this.formaPago() === 'fiado';
    const medioPago = this.formaPago()!;
    const totalVenta = this.total;
    const productosVendidos = this.carrito().map((item) => ({
      nombre: `${item.producto.marca} ${item.producto.nombre}`.trim(),
      cantidad: item.cantidad,
      subtotal: this.subtotal(item),
    }));
    let idVenta = '';
    try {
      const { data, error } = await supabase.rpc('registrar_venta', {
        p_id_negocio: this.sesion.idNegocio,
        p_medio_pago: this.formaPago(),
        p_items: this.carrito().map((item) => ({
          id_producto: item.producto.id,
          cantidad: this.esPorMonto(item.producto) ? 1 : item.cantidad,
          monto: item.monto,
        })),
        p_id_cliente: esFiado && !this.clienteNuevo ? this.clienteFiadoId : null,
        p_nombre_cliente: esFiado && this.clienteNuevo ? this.nombreClienteNuevo.trim() : null,
        p_telefono_cliente: esFiado && this.clienteNuevo ? this.telefonoClienteNuevo.trim() || null : null,
        p_acepta_privacidad: esFiado && this.clienteNuevo ? this.aceptaPrivacidadFiado : false,
      });

      if (error) {
        this.mensaje.set(`No se pudo guardar la venta: ${error.message}`);
        return;
      }
      idVenta = data;
    } catch {
      this.mensaje.set('No se pudo conectar con el servidor. Intenta nuevamente.');
      return;
    } finally {
      this.guardandoVenta.set(false);
    }

    this.carrito.set([]);
    this.formaPago.set(null);
    this.clienteFiadoId = '';
    this.clienteNuevo = false;
    this.nombreClienteNuevo = '';
    this.telefonoClienteNuevo = '';
    this.aceptaPrivacidadFiado = false;
    if (esFiado) await this.cargarClientesFiado();
    this.ventaCompletada.set({
      id: idVenta,
      total: totalVenta,
      medioPago,
      detalles: productosVendidos,
    });
    this.mensaje.set('Venta guardada correctamente.');
  }

  etiquetaFormaPago(medioPago: FormaPago): string {
    const etiquetas: Record<FormaPago, string> = {
      efectivo: 'Efectivo',
      tarjeta: 'Tarjeta',
      transferencia: 'Transferencia',
      fiado: 'Fiado',
    };
    return etiquetas[medioPago];
  }

  nuevaVenta() {
    this.ventaCompletada.set(null);
    this.mensaje.set('Busca un producto o escanéalo para agregarlo');
  }

  // Abre la cámara
  escanear() {
    this.mensaje.set('');
    this.prepararAudio();
    this.escaneando.set(true);
  }

  private prepararAudio() {
    try {
      this.audioContext ??= new AudioContext();
      if (this.audioContext.state === 'suspended') {
        void this.audioContext.resume().catch(() => undefined);
      }
    } catch {
      // Si el navegador no puede iniciar audio, la lectura del código sigue funcionando.
    }
  }

  private reproducirSonidoEscaneo() {
    const audio = this.audioContext;
    if (!audio || audio.state !== 'running') return;

    try {
      const tono = audio.createOscillator();
      const volumen = audio.createGain();
      const ahora = audio.currentTime;

      tono.type = 'sine';
      tono.frequency.setValueAtTime(880, ahora);
      volumen.gain.setValueAtTime(0.12, ahora);
      volumen.gain.exponentialRampToValueAtTime(0.001, ahora + 0.12);

      tono.connect(volumen);
      volumen.connect(audio.destination);
      tono.start(ahora);
      tono.stop(ahora + 0.12);
    } catch {
      // El sonido es opcional: nunca debe impedir que se agregue el producto.
    }
  }

  cerrarEscaner() {
    this.escaneando.set(false);
  }

  // Llega el código leído por la cámara: busca el producto y lo agrega
  alLeer(codigo: string) {
    this.escaneando.set(false);

    const producto = this.productos().find((p) => p.codigoBarra === codigo);
    if (!producto) {
      this.mensaje.set(`El código ${codigo} no corresponde a un producto activo de tu negocio.`);
      return;
    }

    this.reproducirSonidoEscaneo();
    this.agregar(producto);
    this.mensaje.set(`Agregado: ${producto.nombre}`);
  }

  // CREAR: agrega el producto, o le suma 1 si es por unidad y ya está en el carrito
  agregar(producto: Producto) {
    const existente = this.carrito().find((i) => i.producto.id === producto.id);

    if (existente) {
      if (this.esPorMonto(producto)) {
        this.mensaje.set(`${producto.nombre} ya está en el carrito. Cambia su monto si lo necesitas.`);
      } else {
        this.cambiarCantidad(existente, 1);
      }
    } else {
      this.carrito.set([...this.carrito(), { producto, cantidad: 1, monto: null }]);
    }
    this.busqueda = '';
  }

  // ACTUALIZAR: sube o baja la cantidad (solo productos por unidad)
  cambiarCantidad(item: ItemCarrito, cambio: number) {
    const nueva = item.cantidad + cambio;
    if (nueva <= 0) {
      this.quitar(item);
      return;
    }
    this.actualizar(item, { cantidad: nueva });
  }

  // ACTUALIZAR el monto que marca la balanza. Acepta "3.250" o "3250".
  escribirMonto(item: ItemCarrito, texto: string) {
    const monto = soloNumero(texto);
    this.actualizar(item, { monto: monto > 0 ? monto : null });
  }

  // BORRAR: saca el producto del carrito
  quitar(item: ItemCarrito) {
    this.carrito.set(
      this.carrito().filter((i) => i.producto.id !== item.producto.id)
    );
  }

  private actualizar(item: ItemCarrito, cambios: Partial<ItemCarrito>) {
    this.carrito.set(
      this.carrito().map((i) =>
        i.producto.id === item.producto.id ? { ...i, ...cambios } : i
      )
    );
  }
}
