import { Component, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { supabase } from '../supabase';
import { obtenerSesion } from '../sesion';

type Trabajador = { id: string; nombre: string; correo: string; activo: boolean };

@Component({
  selector: 'app-trabajadores',
  imports: [FormsModule, RouterLink],
  templateUrl: './trabajadores.html',
  styleUrl: './trabajadores.css',
})
export class Trabajadores implements OnInit {
  trabajadores = signal<Trabajador[]>([]);
  mensaje = signal('');
  error = signal('');
  guardando = signal(false);

  nombre = '';
  correo = '';
  clave = '';

  sesion: { idUsuario: string; idNegocio: string; rol: string } | null = null;

  async ngOnInit() {
    this.sesion = await obtenerSesion();
    if (!this.sesion || this.sesion.rol !== 'dueno') {
      this.error.set('Solo el dueño puede ver esta pantalla');
      return;
    }
    await this.cargar();
  }

  async cargar() {
    const { data, error } = await supabase
      .from('usuario')
      .select('id, nombre, correo, activo')
      .eq('rol', 'trabajador')
      .order('nombre');

    if (error) {
      this.error.set('No pude cargar los trabajadores');
      return;
    }
    this.trabajadores.set(data ?? []);
  }

  async crear() {
    this.error.set('');
    this.mensaje.set('');

    if (!this.nombre.trim() || !this.correo.trim() || this.clave.length < 8) {
      this.error.set('Completa nombre, correo y una clave temporal de al menos 8 caracteres.');
      return;
    }

    this.guardando.set(true);

    // El trabajador aceptará Términos y Privacidad con su propia cuenta en su primer ingreso.
    const { error } = await supabase.functions.invoke('crear-trabajador', {
      body: {
        nombre: this.nombre.trim(),
        correo: this.correo.trim(),
        clave: this.clave,
      },
    });

    this.guardando.set(false);

    if (error) {
      let texto = 'No pude crear el trabajador';
      try {
        const respuesta = (error as unknown as { context?: Response }).context;
        const json = await respuesta?.json();
        texto = json?.error ?? texto;
      } catch {
        // Si no se puede leer, se queda el mensaje por defecto
      }
      this.error.set(texto);
      return;
    }

    this.mensaje.set(
      `Listo: ${this.nombre.trim()} ya puede entrar con su correo y deberá aceptar los documentos al iniciar sesión.`
    );
    this.nombre = '';
    this.correo = '';
    this.clave = '';
    await this.cargar();
  }

  async cambiarEstado(t: Trabajador) {
    this.error.set('');
    this.mensaje.set('');

    const nuevoEstado = !t.activo;
    const accion = nuevoEstado ? 'reactivar' : 'desactivar';
    if (!confirm(`¿Seguro que quieres ${accion} a ${t.nombre}?`)) return;

    const { error } = await supabase.rpc('cambiar_estado_trabajador', {
      p_id_trabajador: t.id,
      p_activo: nuevoEstado,
    });

    if (error) {
      this.error.set('No pude actualizar el estado del trabajador: ' + error.message);
      return;
    }

    this.mensaje.set(
      nuevoEstado
        ? `${t.nombre} fue reactivado y puede volver a operar.`
        : `${t.nombre} fue desactivado. Su cuenta e historial se conservan, pero ya no podrá operar.`
    );
    await this.cargar();
  }
}
