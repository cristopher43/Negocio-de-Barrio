import { Component, OnInit, signal } from '@angular/core';
import { supabase } from '../supabase';
import { obtenerSesion } from '../sesion';

type Fiado ={
  id: string;
  nombreCliente: string;
  telefono: string | null;
  saldoPendiente: number;
};

@Component({
  imports: [],
  selector: 'app-fiados',
  styleUrl: './fiados.css',
  templateUrl: './fiados.html',
})
export class Fiados implements OnInit {
  fiados = signal<Fiado[]>([]);
  cargando = signal(true);
  error = signal('');

  async ngOnInit() {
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
