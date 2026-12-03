import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { supabase } from './supabase';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit, OnDestroy {
  private suscripcionAuth: { unsubscribe: () => void } | null = null;

  constructor(private router: Router) {}

  ngOnInit() {
    const { data } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === 'PASSWORD_RECOVERY') {
        this.router.navigateByUrl('/actualizar-clave');
        return;
      }

      if (evento === 'SIGNED_OUT') {
        const rutaActual = this.router.url.split('?')[0];
        const rutasPublicas = ['/login', '/terminos', '/privacidad', '/actualizar-clave', '/'];
        if (!rutasPublicas.includes(rutaActual)) {
          this.router.navigate(['/login'], { queryParams: { motivo: 'sesion_vencida' } });
        }
      }
    });

    this.suscripcionAuth = data.subscription;
  }

  ngOnDestroy() {
    this.suscripcionAuth?.unsubscribe();
  }
}
