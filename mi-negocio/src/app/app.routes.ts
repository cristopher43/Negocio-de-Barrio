import { Routes } from '@angular/router';
import { Login } from './login/login';
import { Menu } from './menu/menu';
import { Venta } from './venta/venta';
import { Privacidad } from './privacidad/privacidad';
import { Terminos } from './terminos/terminos';
import { ProductoNuevo } from './producto-nuevo/producto-nuevo';
import { Pendientes } from './pendientes/pendientes';
import { Precios } from './precios/precios';
import { Trabajadores } from './trabajadores/trabajadores';
import { AntesDeEmpezar } from './antes-de-empezar/antes-de-empezar';
import { CambiarClave } from './cambiar-clave/cambiar-clave';
import { requiereAceptacion, requiereDueno, requiereSesion } from './sesion-guard';
import { Fiados } from './fiados/fiados';
import { Ventas } from './ventas/ventas';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', component: Login },
  { path: 'terminos', component: Terminos },
  { path: 'privacidad', component: Privacidad },
  { path: 'actualizar-clave', component: CambiarClave },
  { path: 'antes-de-empezar', component: AntesDeEmpezar, canActivate: [requiereSesion] },
  { path: 'cambiar-clave', component: CambiarClave, canActivate: [requiereAceptacion] },
  { path: 'fiados', component: Fiados, canActivate: [requiereAceptacion] },
  { path: 'ventas', component: Ventas, canActivate: [requiereAceptacion] },
  { path: 'menu', component: Menu, canActivate: [requiereAceptacion] },
  { path: 'vender', component: Venta, canActivate: [requiereAceptacion] },
  { path: 'producto-nuevo', component: ProductoNuevo, canActivate: [requiereAceptacion] },
  { path: 'pendientes', component: Pendientes, canActivate: [requiereDueno] },
  { path: 'precios', component: Precios, canActivate: [requiereDueno] },
  { path: 'trabajadores', component: Trabajadores, canActivate: [requiereDueno] },
  { path: '**', redirectTo: 'login' },
];
