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
  busqueda = '';
  sesion: Sesion | null = null;

  formato = formatoMiles;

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

    const { data, error } = await supabase
      .from('producto')
      .select('id, nombre, precio, tipo_venta, codigo_barra, marca:marca(nombre)')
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
  }

  // Abre la cámara
  escanear() {
    this.mensaje.set('');
    this.escaneando.set(true);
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
