import { Component, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { supabase } from '../supabase';
import { obtenerSesion, Sesion } from '../sesion';
import { UsuarioAvatarComponent } from '../usuario-avatar.component';

@Component({
  selector: 'app-menu',
  imports: [RouterLink, UsuarioAvatarComponent],
  templateUrl: './menu.html',
  styleUrl: './menu.css',
})
export class Menu implements OnInit {
  sesion: Sesion | null = null;
  productosStockBajo = signal<{ id: string; nombre: string; stock: number; minimo: number }[]>([]);

  constructor(private router: Router) {}

  // Al abrir el menú, carga quién está usando la app
  async ngOnInit() {
    this.sesion = await obtenerSesion();

    if (this.sesion) {
      await this.cargarPendientes(this.sesion.idNegocio);
      await this.cargarStockBajo(this.sesion.idNegocio);
    }
  }

  // Cierra la sesión guardada y vuelve al login
  async salir() {
    await supabase.auth.signOut();
    this.router.navigateByUrl('/login');
  }

  productosPendientes = signal(0);

  async cargarPendientes(idNegocio: string) {
    const { count, error } = await supabase
      .from('producto')
      .select('id', { count: 'exact', head: true })
      .eq('id_negocio', idNegocio)
      .eq('estado_precio', 'pendiente')
      .eq('activo', true);

    if (error) return;

    this.productosPendientes.set(count ?? 0);
  }

  async cargarStockBajo(idNegocio: string) {
    const { data, error } = await supabase
      .from('producto')
      .select('id, nombre, stock, stock_minimo, control_stock')
      .eq('id_negocio', idNegocio)
      .eq('activo', true)
      .eq('control_stock', true);
    if (error) return;
    this.productosStockBajo.set((data ?? [])
      .filter(p => Number(p.stock) <= Number(p.stock_minimo))
      .map(p => ({ id: p.id, nombre: p.nombre, stock: Number(p.stock), minimo: Number(p.stock_minimo) })));
  }
}
