import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { supabase } from '../supabase';
import { obtenerSesion, tieneAceptacionVigente, traducirErrorAuth } from '../sesion';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login implements OnInit {
  correo = '';
  clave = '';
  error = signal('');
  mensaje = signal('');
  cargando = signal(false);
  modoRecuperacion = signal(false);

  constructor(
    private router: Router,
    private route: ActivatedRoute
  ) {}

  async ngOnInit() {
    const motivo = this.route.snapshot.queryParamMap.get('motivo');
    if (motivo === 'sesion_vencida') {
      this.error.set('Tu sesión venció o tu cuenta fue desactivada. Inicia sesión nuevamente.');
    } else if (motivo === 'clave_actualizada') {
      this.mensaje.set('Tu clave se actualizó correctamente. Ya puedes iniciar sesión.');
    }

    const { data } = await supabase.auth.getSession();
    if (!data.session) return;

    const sesion = await obtenerSesion();
    if (!sesion) {
      await supabase.auth.signOut();
      return;
    }

    const aceptado = await tieneAceptacionVigente(sesion.idUsuario);
    this.router.navigateByUrl(aceptado ? '/menu' : '/antes-de-empezar');
  }

  async entrar() {
    this.error.set('');
    this.mensaje.set('');

    const correoLimpio = this.correo.trim();
    if (!correoLimpio || !this.clave) {
      this.error.set('Ingresa tu correo y tu clave para continuar.');
      return;
    }

    this.cargando.set(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: correoLimpio,
      password: this.clave,
    });

    if (error) {
      this.cargando.set(false);
      this.error.set(traducirErrorAuth(error.message));
      return;
    }

    const sesion = await obtenerSesion();
    this.cargando.set(false);

    if (!sesion) {
      await supabase.auth.signOut();
      this.error.set('Tu cuenta está desactivada o no tiene un negocio asignado. Habla con el dueño.');
      return;
    }

    const aceptado = await tieneAceptacionVigente(sesion.idUsuario);
    this.router.navigateByUrl(aceptado ? '/menu' : '/antes-de-empezar');
  }

  abrirRecuperacion(event: Event) {
    event.preventDefault();
    this.error.set('');
    this.mensaje.set('');
    this.modoRecuperacion.set(true);
  }

  volverALogin() {
    this.error.set('');
    this.mensaje.set('');
    this.modoRecuperacion.set(false);
  }

  async enviarRecuperacion() {
    this.error.set('');
    this.mensaje.set('');

    const correoLimpio = this.correo.trim();
    if (!correoLimpio) {
      this.error.set('Escribe tu correo electrónico para enviarte el enlace de recuperación.');
      return;
    }

    this.cargando.set(true);
    const redirectTo = `${window.location.origin}/actualizar-clave`;
    const { error } = await supabase.auth.resetPasswordForEmail(correoLimpio, { redirectTo });
    this.cargando.set(false);

    if (error) {
      this.error.set(traducirErrorAuth(error.message));
      return;
    }

    this.mensaje.set(
      'Si el correo existe en el sistema, recibirás un enlace para crear una clave nueva.'
    );
  }
}
