import { Component, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { supabase } from '../supabase';
import { obtenerSesion, Sesion } from '../sesion';
import { FormatoMilesDirective } from '../formato-miles.directive';
import { UsuarioAvatarComponent } from '../usuario-avatar.component';
import { Escaner } from '../escaner/escaner';

type Marca = { id: string; nombre: string };

@Component({
  selector: 'app-producto-nuevo',
  imports: [FormsModule, RouterLink, FormatoMilesDirective, UsuarioAvatarComponent, Escaner],
  templateUrl: './producto-nuevo.html',
  styleUrl: './producto-nuevo.css',
})
export class ProductoNuevo implements OnInit {
  marcas = signal<Marca[]>([]);
  mensaje = signal('');
  error = signal('');

  sesion: Sesion | null = null;

  marcaId = '';
  marcaNueva = '';
  nombre = '';
  codigoBarra = '';
  escaneando = false;
  // 'unidad' = con stock, 'monto' = por balanza (la pestaña del HTML usa 'monto')
  tipoVenta = 'unidad';
  cantidad: number | null = null;
  stockMinimo = 5;

  async ngOnInit() {
    this.sesion = await obtenerSesion();
    if (!this.sesion) {
      this.error.set('No encontré tu negocio. Vuelve a entrar.');
      return;
    }

    const { data, error } = await supabase
      .from('marca')
      .select('id, nombre')
      .order('nombre');

    if (error) {
      this.error.set('No pude cargar las marcas');
      return;
    }
    this.marcas.set(data ?? []);
  }

  // Llega el código leído por la cámara
  alLeerCodigo(codigo: string) {
    this.codigoBarra = codigo;
    this.escaneando = false;
    this.mensaje.set('Código leído: ' + codigo);
  }

  async guardar() {
    this.error.set('');
    this.mensaje.set('');

    if (!this.sesion) return;
    if (!this.nombre.trim()) {
      this.error.set('Escribe el nombre del producto');
      return;
    }

    const esUnidad = this.tipoVenta === 'unidad';

    if (esUnidad && (!this.cantidad || this.cantidad <= 0)) {
      this.error.set('Escribe cuántas unidades llegaron');
      return;
    }
    if (esUnidad && (!Number.isInteger(this.stockMinimo) || this.stockMinimo < 0)) {
      this.error.set('El mínimo de stock debe ser un número entero igual o mayor que cero.');
      return;
    }

    const codigo = this.codigoBarra.trim();
    if (codigo) {
      // Un código de barras solo puede estar en un producto
      const { data: existe } = await supabase
        .from('producto')
        .select('id')
        .eq('codigo_barra', codigo)
        .maybeSingle();

      if (existe) {
        this.error.set('Ese código de barras ya está registrado en otro producto');
        return;
      }
    }

    const { idNegocio, idUsuario } = this.sesion;

    // 1. Si la marca es nueva, se crea o se reutiliza si ya existía
    let idMarca: string | null = null;
    if (this.marcaId === 'nueva') {
      const nombreMarca = this.marcaNueva.trim();
      if (!nombreMarca) {
        this.error.set('Escribe el nombre de la marca nueva');
        return;
      }

      const { data: existente } = await supabase
        .from('marca')
        .select('id')
        .eq('id_negocio', idNegocio)
        .ilike('nombre', nombreMarca)
        .maybeSingle();

      if (existente) {
        idMarca = existente.id;
      } else {
        const { data, error } = await supabase
          .from('marca')
          .insert({ id_negocio: idNegocio, nombre: nombreMarca, estado: 'pendiente' })
          .select('id')
          .single();

        if (error || !data) {
          this.error.set('No pude crear la marca: ' + (error?.message || 'Error desconocido'));
          return;
        }
        idMarca = data.id;
        this.marcas.set([...this.marcas(), { id: data.id, nombre: nombreMarca }]);
      }
    } else if (this.marcaId) {
      idMarca = this.marcaId;
    }

    // 2. Por unidad queda pendiente de precio. Por balanza queda activo de inmediato.
    // La base solo acepta 'unidad' o 'valor', así que 'monto' se guarda como 'valor'.
    const { data: producto, error: errorProducto } = await supabase
      .from('producto')
      .insert({
        id_negocio: idNegocio,
        id_marca: idMarca,
        nombre: this.nombre.trim(),
        codigo_barra: codigo || null,
        tipo_venta: esUnidad ? 'unidad' : 'valor',
        estado_precio: esUnidad ? 'pendiente' : 'activo',
        control_stock: esUnidad,
        stock: esUnidad ? this.cantidad : null,
        stock_minimo: esUnidad ? this.stockMinimo : 0,
      })
      .select('id')
      .single();

    if (errorProducto) {
      this.error.set('No pude guardar el producto: ' + errorProducto.message);
      return;
    }

    // 3. Solo los productos con stock registran entrada de stock
    if (esUnidad) {
      await supabase.from('movimiento_stock').insert({
        id_producto: producto.id,
        id_usuario: idUsuario,
        tipo: 'entrada',
        cantidad: this.cantidad,
        motivo: 'Llegada de mercadería',
      });
    }

    this.mensaje.set(
      esUnidad
        ? 'Listo. Quedó esperando precio.'
        : 'Listo. El producto por balanza ya está disponible en Venta.'
    );
    this.nombre = '';
    this.codigoBarra = '';
    this.tipoVenta = 'unidad';
    this.cantidad = null;
    this.stockMinimo = 5;
    this.marcaId = '';
    this.marcaNueva = '';
  }
}
