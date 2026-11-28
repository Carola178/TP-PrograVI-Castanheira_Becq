import { Injectable } from '@angular/core';
import { Auth } from './auth';
import { PeliculaData } from '../models/peliculaData';
import { Butaca } from '../models/butacaData';
import { Producto } from '../models/productoData';

export interface UsuarioCompra {
    id?: number;
    authId?: string;
    esRegistrado: boolean;
    creditoDisponible: number;
    fechaNacimiento?: string;
}

export interface ConfiguracionDescuento {
    clave: string;
    valor: number;
    descripcion?: string;
}

export interface ItemCandySeleccionado {
    producto: Producto;
    cantidad: number;
}

@Injectable({
    providedIn: 'root'
})
export class CompraServicio {

    public funcionId: number | string | null = null;
    public fechaSeleccionada: string = '';
    public horarioSeleccionado: string = '';
    public idiomaSeleccionado: string = 'Castellano';
    public dimensionSeleccionada: string = '2D';

    public asientosSeleccionados: Butaca[] = [];
    public productosCandy: ItemCandySeleccionado[] = [];

    public usuarioInfo: UsuarioCompra = {
        esRegistrado: false,
        creditoDisponible: 0
    };

    public peliculaSeleccionada: PeliculaData | null = null;

    constructor(private auth: Auth) {}

    private get supabase() {
        return this.auth.supabase;
    }

    seleccionarFuncion(
        pelicula: PeliculaData | any,
        funcionId?: number | string
    ): void {

        if (pelicula) {
            this.peliculaSeleccionada = pelicula;
        }

        if (funcionId !== undefined) {
            this.funcionId = funcionId;
        }
    }

    seleccionarAsientos(
        asientos: Butaca[],
        funcionId?: number | string
    ): void {

        this.asientosSeleccionados = asientos;

        if (funcionId !== undefined) {
            this.funcionId = funcionId;
        }
    }

    async cargarUsuarioCompra(): Promise<void> {
        const { data: sesion, error: errorSesion } =
            await this.supabase.auth.getSession();

        if (errorSesion) {
            throw errorSesion;
        }

        if (!sesion.session) {
            this.usuarioInfo = {
                esRegistrado: false,
                creditoDisponible: 0
            };
            return;
        }

        const { data: autenticacion, error: errorAuth } =
            await this.supabase.auth.getUser();

        if (errorAuth || !autenticacion.user) {
            throw new Error(
                'No se pudo identificar al usuario autenticado.'
            );
        }

        const { data: usuario, error } =
            await this.supabase
                .from('Usuarios')
                .select('id, auth_id, fechaNacimiento, creditoDisponible')
                .eq('auth_id', autenticacion.user.id)
                .single();

        if (error || !usuario) {
            throw new Error(
                'No se encontró el usuario en la base de datos.'
            );
        }

        this.usuarioInfo = {
            id: usuario.id,
            authId: usuario.auth_id,
            esRegistrado: true,
            creditoDisponible: Number(usuario.creditoDisponible) || 0,
            fechaNacimiento: usuario.fechaNacimiento
        };

        console.log('Usuario de la compra:', this.usuarioInfo);
    }

    agregarProductoCandy(producto: Producto): void {

        const index = this.productosCandy.findIndex(
            item => item.producto.id === producto.id
        );

        if (index >= 0) {
            this.productosCandy[index].cantidad++;
        } else {
            this.productosCandy.push({
                producto,
                cantidad: 1
            });
        }
    }

    reducirProductoCandy(productoId: number | string): void {

        const index = this.productosCandy.findIndex(
            item => item.producto.id === productoId
        );

        if (index >= 0) {
            this.productosCandy[index].cantidad--;

            if (this.productosCandy[index].cantidad <= 0) {
                this.productosCandy.splice(index, 1);
            }
        }
    }

    getCantidadProducto(productoId: number | string): number {

        const item = this.productosCandy.find(
            i => i.producto.id === productoId
        );

        return item ? item.cantidad : 0;
    }

    obtenerPorcentajeDescuentoProducto(producto: Producto): number {
    const descuento = String(producto?.descuento_semanal ?? '');

    const coincidencia = descuento.match(/(\d+(?:[.,]\d+)?)\s*%/);

    if (!coincidencia) {
        return 0;
    }

    const porcentaje = Number(coincidencia[1].replace(',', '.'));

    if (porcentaje < 0 || porcentaje > 100) {
        return 0;
    }

    return porcentaje;
}

    obtenerPrecioFinalProducto(producto: Producto): number {
        const precio = Number(producto?.precio) || 0;
        const porcentaje =
            this.obtenerPorcentajeDescuentoProducto(producto);
        const descuento = (precio * porcentaje) / 100;
        return Math.round((precio - descuento) * 100) / 100;
    }

    getResumenCompra() {
        const totalEntradas = this.asientosSeleccionados.reduce(
            (acc, b: any) => {

                const fila = b?.fila?.toUpperCase();

                const esVip =
                    b?.esVip || ['R', 'S', 'T'].includes(fila);

                const esDiscapacidad =
                    b?.esDiscapacidad ||
                    b?.tipo === 'DISCAPACIDAD';

                let precioBase = 25000;

                if (esDiscapacidad) {
                    precioBase = 20000;
                } else if (esVip) {
                    precioBase = 65000;
                }

                return acc + (Number(b.precio) || precioBase);

            }, 0
        );

        const totalCandy = this.productosCandy.reduce(
            (acc, item) => {
                const precio =
                    this.obtenerPrecioFinalProducto(item.producto);

                const cantidad = Number(item.cantidad) || 1;

                return acc + (precio * cantidad);
            }, 0
        );

        return {
            pelicula: this.peliculaSeleccionada,
            funcionId: this.funcionId,
            asientos: this.asientosSeleccionados,
            candy: this.productosCandy,
            usuario: this.usuarioInfo,
            totalEntradas,
            totalCandy,
            totalGeneral: totalEntradas + totalCandy
        };
    }

    calcularPuntosGanados(): number {
        if (!this.usuarioInfo.esRegistrado) {
            return 0;
        }

        return this.productosCandy.reduce((total, item) => {
            const puntos = Number(item.producto.puntos_canje) || 0;
            const cantidad = Number(item.cantidad) || 1;

            return total + (puntos * cantidad);
        }, 0);
    }

async confirmarYGuardarCompra(
    montoOMetodo: string | number = 'Efectivo',
    creditoAplicado: number = 0,
    montoDescuento: number = 0
): Promise<{
    exito: boolean;
    codigoQR?: string;
    error?: any
}> {

    try {

        await this.cargarUsuarioCompra();

        // Validar función y asientos seleccionados
        if (!this.funcionId || this.asientosSeleccionados.length === 0) {
            throw new Error(
                'No hay una función o asientos seleccionados.'
            );
        }

        // Preparar los asientos
        const asientos = this.asientosSeleccionados.map(asiento => ({
            fila: asiento.fila.toUpperCase(),
            columna: Number(asiento.columna)
        }));

        // Preparar los productos Candy
        const productos = this.productosCandy.map(item => ({
            productoId: Number(item.producto.id),
            cantidad: Number(item.cantidad)
        }));

        // Ejecutar la compra atómica en Supabase
        const { data, error } = await this.supabase.rpc(
            'confirmar_compra',
            {
                p_funcion_id: Number(this.funcionId),
                p_asientos: asientos,
                p_productos: productos,
                p_credito: creditoAplicado
            }
        );

        if (error) {
            throw error;
        }

        if (!data?.exito) {
            throw new Error(
                'No se pudo confirmar la compra.'
            );
        }

        console.log('Compra registrada correctamente:', data);
        console.log('ID de compra:', data.compraId);
        console.log('Código QR:', data.codigoQR);
        console.log('Total abonado:', data.total);
        console.log('Puntos ganados:', data.puntosGanados);

        return {
            exito: true,
            codigoQR: data.codigoQR
        };

    } catch (err) {

        console.error(
            'Error general en confirmarYGuardarCompra:',
            err
        );

        return {
            exito: false,
            error: err
        };
    }
}

    limpiar(): void {

        this.funcionId = null;
        this.fechaSeleccionada = '';
        this.horarioSeleccionado = '';
        this.idiomaSeleccionado = 'Castellano';
        this.dimensionSeleccionada = '2D';

        this.asientosSeleccionados = [];
        this.productosCandy = [];

        this.peliculaSeleccionada = null;

        this.usuarioInfo = {
            esRegistrado: false,
            creditoDisponible: 0
        };
    }

    private calcularEdad(fechaNacimientoStr?: string): number {

        if (!fechaNacimientoStr) return 0;

        const hoy = new Date();
        const nacimiento = new Date(fechaNacimientoStr);

        let edad = hoy.getFullYear() - nacimiento.getFullYear();

        const mes = hoy.getMonth() - nacimiento.getMonth();

        if (
            mes < 0 ||
            (mes === 0 && hoy.getDate() < nacimiento.getDate())
        ) {
            edad--;
        }

        return edad;
    }

    async calcularPorcentajeDescuento(): Promise<number> {

        if (!this.usuarioInfo.esRegistrado || !this.usuarioInfo.id) {
            return 0;
        }

        try {

            const { data: configs, error: errConfigs } =
                await this.supabase
                    .from('configuracionesAdmin')
                    .select('clave, valor');

            if (errConfigs) {
                console.error(
                    'Error al leer configuraciones desde BDD:',
                    errConfigs
                );
            }

            const itemPrimera = configs?.find(
                c => c.clave === 'descuento_primera_compra'
            );

            const itemMayorEdad = configs?.find(
                c => c.clave === 'descuento_mayor_edad'
            );

            const porcPrimeraCompra = itemPrimera
                ? Number(itemPrimera.valor)
                : 20;

            const porcMayorEdad = itemMayorEdad
                ? Number(itemMayorEdad.valor)
                : 0;

            let totalCompras = 0;

            const res = await this.supabase
                .from('compras')
                .select('id', { count: 'exact', head: true })
                .eq('usuarioId', this.usuarioInfo.id);

            totalCompras = res.count || 0;

            let porcentajeAplicable = 0;

            if (totalCompras === 0) {

                porcentajeAplicable = Math.max(
                    porcentajeAplicable,
                    porcPrimeraCompra
                );
            }

            const edad = this.calcularEdad(
                this.usuarioInfo.fechaNacimiento
            );

            if (edad >= 60 && porcMayorEdad > 0) {

                porcentajeAplicable = Math.max(
                    porcentajeAplicable,
                    porcMayorEdad
                );
            }

            return porcentajeAplicable;

        } catch (err) {

            console.error('Error calculando descuento:', err);

            return 0;
        }
    }

    async obtenerConfiguracionesDescuentos():
        Promise<ConfiguracionDescuento[]> {

        const { data, error } = await this.supabase
            .from('configuracionesAdmin')
            .select('clave, valor')
            .in('clave', [
                'descuento_primera_compra',
                'descuento_mayor_edad'
            ]);

        if (error || !data || data.length === 0) {

            return [
                {
                    clave: 'descuento_primera_compra',
                    valor: 20
                },
                {
                    clave: 'descuento_mayor_edad',
                    valor: 0
                }
            ];
        }

        return data.map(item => ({
            clave: item.clave,
            valor: Number(item.valor)
        }));
    }

    async guardarPorcentajeDescuento(
        clave: string,
        nuevoPorcentaje: number
    ): Promise<boolean> {

        try {

            const { data, error: updateError } =
                await this.supabase
                    .from('configuracionesAdmin')
                    .update({ valor: nuevoPorcentaje })
                    .eq('clave', clave)
                    .select();

            if (updateError) {

                console.error(
                    `Error actualizando descuento ${clave}:`,
                    updateError
                );

                return false;
            }

            if (!data || data.length === 0) {

                const { error: insertError } =
                    await this.supabase
                        .from('configuracionesAdmin')
                        .insert({
                            clave: clave,
                            valor: nuevoPorcentaje
                        });

                if (insertError) {

                    console.error(
                        `Error insertando descuento ${clave}:`,
                        insertError
                    );

                    return false;
                }
            }

            return true;

        } catch (err) {

            console.error(
                'Error general al guardar descuento:',
                err
            );

            return false;
        }
    }
}