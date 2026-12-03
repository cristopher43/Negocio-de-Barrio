import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatePipe, KeyValuePipe } from '@angular/common';
import { supabase } from '../supabase';
import { obtenerSesion, Sesion } from '../sesion';
import { formatoMiles } from '../formato';

type VentaDetalle = { id_producto: string; nombre: string; cantidad: number; subtotal: number };
type VentaRegistro = {
  id: string; fecha: string; total: number; medio_pago: string; estado: string;
  motivo_anulacion: string | null; detalles: VentaDetalle[];
};
type Solicitud = {
  id: string; id_venta: string; motivo: string; monto: number; estado: string;
  fecha: string; motivo_rechazo: string | null;
};
type PeriodoVentas = 'hoy' | 'ayer' | 'semana';

@Component({
  selector: 'app-ventas',
  imports: [FormsModule, RouterLink, DatePipe, KeyValuePipe],
  templateUrl: './ventas.html',
  styleUrl: './ventas.css',
})
export class Ventas implements OnInit {
  sesion: Sesion | null = null;
  ventas = signal<VentaRegistro[]>([]);
  anulaciones = signal<VentaRegistro[]>([]);
  devoluciones = signal<Solicitud[]>([]);
  resumen = signal<{ cantidad_ventas: number; ventas_brutas: number; devoluciones: number; total: number; por_medio: Record<string, number> } | null>(null);
  cargando = signal(true);
  error = signal('');
  formato = formatoMiles;
  fecha = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Santiago' });
  periodoVentas = signal<PeriodoVentas>('hoy');
  busquedaVentas = '';

  get esDueno() { return this.sesion?.rol === 'dueno'; }

  get ventasFiltradas(): VentaRegistro[] {
    const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Santiago' });
    const ayer = new Date(Date.now() - 86400000).toLocaleDateString('sv-SE', { timeZone: 'America/Santiago' });
    const periodo = this.periodoVentas();
    const termino = this.busquedaVentas.trim().toLowerCase();
    const haceUnaSemana = Date.now() - 7 * 86400000;

    return this.ventas().filter((venta) => {
      const fechaDia = new Date(venta.fecha).toLocaleDateString('sv-SE', { timeZone: 'America/Santiago' });
      const cumplePeriodo = periodo === 'hoy'
        ? fechaDia === hoy
        : periodo === 'ayer'
          ? fechaDia === ayer
          : new Date(venta.fecha).getTime() >= haceUnaSemana;
      const textoVenta = `${venta.id} ${venta.medio_pago} ${venta.estado} ${venta.detalles.map((d) => d.nombre).join(' ')}`.toLowerCase();
      return cumplePeriodo && (!termino || textoVenta.includes(termino));
    });
  }

  cambiarPeriodo(periodo: PeriodoVentas) { this.periodoVentas.set(periodo); }

  async ngOnInit() {
    this.sesion = await obtenerSesion();
    if (!this.sesion) {
      this.error.set('Inicia sesión para ver las ventas.');
      this.cargando.set(false);
      return;
    }
    await this.cargar();
  }

  async cargar() {
    if (!this.sesion) return;
    this.cargando.set(true);
    this.error.set('');
    const desde = new Date(Date.now() - 30 * 86400000).toISOString();
    const { data, error } = await supabase.from('venta')
      .select('id, fecha, total, medio_pago, estado, motivo_anulacion')
      .eq('id_negocio', this.sesion.idNegocio).gte('fecha', desde)
      .order('fecha', { ascending: false }).limit(100);
    if (error) {
      console.error('Error real al cargar las ventas desde Supabase:', error);
      this.error.set(`No pude cargar las ventas: ${error.message} (código ${error.code}).`);
      this.cargando.set(false);
      return;
    }
    const registros = data ?? [];
    const ids = registros.map(v => v.id);
    const { data: lineas } = ids.length
      ? await supabase.from('detalle_venta').select('id_venta,id_producto,cantidad,subtotal,producto:producto(nombre)').in('id_venta', ids)
      : { data: [] as any[] };
    const detalles = (lineas ?? []) as any[];
    const ventas = registros.map(v => ({
      ...v, total: Number(v.total), detalles: detalles.filter(d => d.id_venta === v.id).map(d => ({
        id_producto: d.id_producto, nombre: d.producto?.nombre ?? 'Producto',
        cantidad: Number(d.cantidad), subtotal: Number(d.subtotal),
      })),
    }));
    this.ventas.set(ventas as VentaRegistro[]);
    this.anulaciones.set(ventas.filter(v => v.estado === 'pendiente_anulacion') as VentaRegistro[]);

    const { data: devoluciones, error: errorDev } = await supabase.from('solicitud_devolucion')
      .select('id,id_venta,motivo,monto,estado,fecha,motivo_rechazo')
      .eq('id_negocio', this.sesion.idNegocio).eq('estado', 'pendiente').order('fecha');
    if (errorDev && this.esDueno) this.error.set('No pude cargar las solicitudes pendientes.');
    this.devoluciones.set((devoluciones ?? []).map(d => ({ ...d, monto: Number(d.monto) })) as Solicitud[]);
    await this.cargarResumen();
    this.cargando.set(false);
  }

  async cargarResumen() {
    if (!this.esDueno) return;
    const { data, error } = await supabase.rpc('resumen_ventas_dia', { p_fecha: this.fecha });
    if (error) { this.error.set('No pude cargar el resumen diario.'); return; }
    this.resumen.set(data as { cantidad_ventas: number; ventas_brutas: number; devoluciones: number; total: number; por_medio: Record<string, number> });
  }

  async pedirAnulacion(venta: VentaRegistro) {
    const motivo = window.prompt('¿Por qué solicitas anular esta venta?');
    if (!motivo?.trim()) return;
    const { error } = await supabase.rpc('solicitar_anulacion', { p_id_venta: venta.id, p_motivo: motivo.trim() });
    if (error) { this.error.set(error.message); return; }
    await this.cargar();
  }

  async resolverAnulacion(venta: VentaRegistro, aprobar: boolean) {
    const motivoRechazo = aprobar ? null : window.prompt('Escribe por qué rechazas la solicitud:');
    if (!aprobar && !motivoRechazo?.trim()) return;
    const { error } = await supabase.rpc('resolver_anulacion', {
      p_id_venta: venta.id, p_aprobar: aprobar, p_motivo_rechazo: motivoRechazo?.trim() ?? null,
    });
    if (error) { this.error.set(error.message); return; }
    await this.cargar();
  }

  async pedirDevolucion(venta: VentaRegistro) {
    const motivo = window.prompt('¿Por qué se solicita la devolución?');
    if (!motivo?.trim()) return;
    const items: { id_producto: string; cantidad: number }[] = [];
    for (const linea of venta.detalles) {
      const valor = window.prompt(`Cantidad a devolver de ${linea.nombre} (máximo ${linea.cantidad}). Escribe 0 si no se devuelve:` , '0');
      if (valor === null) return;
      const cantidad = Number(valor);
      if (!Number.isFinite(cantidad) || cantidad < 0 || cantidad > linea.cantidad) {
        this.error.set(`La cantidad para ${linea.nombre} no es válida.`); return;
      }
      if (cantidad > 0) items.push({ id_producto: linea.id_producto, cantidad });
    }
    if (!items.length) { this.error.set('Indica al menos un producto para devolver.'); return; }
    const { error } = await supabase.rpc('solicitar_devolucion', {
      p_id_venta: venta.id, p_items: items, p_motivo: motivo.trim(),
    });
    if (error) { this.error.set(error.message); return; }
    await this.cargar();
  }

  async resolverDevolucion(solicitud: Solicitud, aprobar: boolean) {
    const motivoRechazo = aprobar ? null : window.prompt('Escribe por qué rechazas la devolución:');
    if (!aprobar && !motivoRechazo?.trim()) return;
    const { error } = await supabase.rpc('resolver_devolucion', {
      p_id_devolucion: solicitud.id, p_aprobar: aprobar, p_motivo_rechazo: motivoRechazo?.trim() ?? null,
    });
    if (error) { this.error.set(error.message); return; }
    await this.cargar();
  }
}
