import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { supabase } from '../supabase';
import { obtenerSesion } from '../sesion';
import { formatoMiles, soloNumero } from '../formato';

type Fiado ={
  id: string;
  nombreCliente: string;
  telefono: string | null;
  saldoPendiente: number;
};

@Component({
  imports: [FormsModule, RouterLink],
  selector: 'app-fiados',
  styleUrl: './fiados.css',
  templateUrl: './fiados.html',
})
export class Fiados implements OnInit {
  fiados = signal<Fiado[]>([]);
  cargando = signal(true);
  error = signal('');
  formato = formatoMiles;
  clienteEnPago = signal<string | null>(null);
  montoPago = '';
  observacionPago = '';
  errorPago = signal('');
  guardandoPago = signal(false);

  abrirPago(fiado: Fiado) {
    this.clienteEnPago.set(fiado.id);
    this.montoPago = '';
    this.observacionPago = '';
    this.errorPago.set('');
  }

  cerrarPago() {
    this.clienteEnPago.set(null);
    this.errorPago.set('');
  }

  async registrarPago(fiado: Fiado) {
    const monto = soloNumero(this.montoPago);
    if (monto <= 0 || monto > fiado.saldoPendiente) {
      this.errorPago.set('Escribe un monto mayor que cero y no superior a la deuda.');
      return;
    }
    this.guardandoPago.set(true);
    const { error } = await supabase.rpc('registrar_pago_fiado', {
      p_id_cliente: fiado.id,
      p_monto: monto,
      p_observacion: this.observacionPago.trim() || null,
    });
    this.guardandoPago.set(false);
    if (error) {
      this.errorPago.set(error.message);
      return;
    }
    this.clienteEnPago.set(null);
    await this.cargarFiados();
  }

  async ngOnInit() {
    await this.cargarFiados();
  }

  private async cargarFiados() {
    this.cargando.set(true);
    const sesion = await obtenerSesion();
    if (!sesion) {
      this.error.set('Inicia sesión para ver los fiados.');
      this.cargando.set(false);
      return;
    }
    const { data, error } = await supabase
      .from('cliente_fiado')
      .select('id, nombre, telefono, saldo')
      .eq('id_negocio', sesion.idNegocio)
      .eq('activo', true)
      .gt('saldo', 0)
      .order('nombre');

    if (error) this.error.set('No pude cargar los fiados.');
    else this.fiados.set((data ?? []).map((c) => ({
      id: c.id,
      nombreCliente: c.nombre,
      telefono: c.telefono,
      saldoPendiente: Number(c.saldo),
    })));
    this.cargando.set(false);
  }
}
