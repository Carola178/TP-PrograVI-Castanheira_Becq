import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../enviroments/enviroments';
import { PeliculaData } from '../models/peliculaData';
import { Butaca } from '../models/butacaData';
import { Producto } from '../models/productoData';

export interface UsuarioCompra {
    id?: string;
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

    private supabase: SupabaseClient;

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

    // Película seleccionada: únicamente en memoria
    public peliculaSeleccionada: PeliculaData | null = null;

    constructor() {
        this.supabase = createClient(
            environment.supabaseUrl,
            environment.supabasePublishableKey
        );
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

    getResumenCompra() {

        const totalEntradas = this.asientosSeleccionados.reduce(
            (acc, b: any) => {

                const fila = b?.fila?.toUpperCase();

                const esVip =
                    b?.esVip || ['R', 'S', 'T'].includes(fila);

                const precioBase = esVip ? 7500 : 5000;

                return acc + (Number(b.precio) || precioBase);

            }, 0
        );

        const totalCandy = this.productosCandy.reduce(
            (acc, item: any) => {

                const precio =
                    Number(item?.producto?.precio) ||
                    Number(item?.precio) ||
                    0;

                const cant = Number(item?.cantidad) || 1;

                return acc + (precio * cant);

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

            // Validar que exista una función y asientos seleccionados
            if (!this.funcionId || this.asientosSeleccionados.length === 0) {
                throw new Error('No hay una función o asientos seleccionados.');
            }

            // Obtener los datos de la función
            const { data: funcion, error: errorFuncion } =
                await this.supabase
                    .from('funciones')
                    .select('*')
                    .eq('id', this.funcionId)
                    .eq('estado', 'ACTIVA')
                    .single();

            if (errorFuncion || !funcion) {
                throw new Error('No se encontró una función activa.');
            }

            // Preparar los detalles de las entradas
            const detallesEntradas = this.asientosSeleccionados.map(
                (asiento: any) => {

                    const fila = asiento.fila.toUpperCase();

                    let precioBase = 25000;

                    if (
                        asiento.esDiscapacidad ||
                        asiento.tipo === 'DISCAPACIDAD'
                    ) {
                        precioBase = 20000;

                    } else if (
                        asiento.esVip ||
                        asiento.tipo === 'VIP' ||
                        ['R', 'S', 'T'].includes(fila)
                    ) {
                        precioBase = 65000;
                    }

                    return {
                        tipo: 'ENTRADA',
                        peliculaId: funcion.pelicula_id,
                        productoId: null,
                        asiento: `${asiento.fila}-${asiento.columna}`,
                        cantidad: 1,
                        precioUnitario: Number(
                            asiento.precio ?? precioBase
                        ),
                        fechaHoraFuncion:
                            `${funcion.fecha}T${funcion.horario}`,
                        sala: funcion.sala,
                        funcion_id: funcion.id
                    };
                }
            );

            // Preparar los detalles de los productos Candy
            const detallesCandy = this.productosCandy.map(
                (item: any) => ({
                    tipo: 'CANDY',
                    peliculaId: null,
                    productoId: item.producto.id,
                    asiento: null,
                    cantidad: Number(item.cantidad) || 1,
                    precioUnitario: Number(item.producto.precio),
                    fechaHoraFuncion: null,
                    sala: null,
                    funcion_id: null
                })
            );

            // Unificar entradas y productos Candy
            const detalles = [
                ...detallesEntradas,
                ...detallesCandy
            ];

            // Calcular importe total de los detalles
            const subtotalDetalles = detalles.reduce(
                (acc, detalle) =>
                    acc + detalle.precioUnitario * detalle.cantidad,
                0
            );

            let montoTotalCalculado = subtotalDetalles;

            if (typeof montoOMetodo === 'number') {
                montoTotalCalculado = montoOMetodo;
            }

            // Validar consistencia de los importes
            if (
                !Number.isFinite(subtotalDetalles) ||
                Math.abs(montoTotalCalculado - subtotalDetalles) > 0.01
            ) {
                throw new Error(
                    'El total de la compra no coincide con sus detalles.'
                );
            }

            // Aplicar descuento
            const subtotalConDescuento = Math.max(
                0,
                montoTotalCalculado - montoDescuento
            );

            // Aplicar crédito
            const montoFinal = Math.max(
                0,
                subtotalConDescuento - creditoAplicado
            );

            // Generar código QR
            const codigoQRGenerado =
                `CINE-${Math.random().toString(36).substring(2, 9).toUpperCase()}-${Date.now()}`;

            // Preparar los datos generales de la compra
            const compraData = {
                usuarioId: this.usuarioInfo.id || null,
                total: montoFinal,
                descuentoAplicado: montoDescuento,
                creditoUsado: creditoAplicado,
                puntosGanados: 0,
                puntosUsados: 0,
                codigoQr: codigoQRGenerado,
                estado: 'CONFIRMADA',
                qrEntradaValidado: false,
                qrCandyValidado: false
            };

            // Guardar la compra
            const { data: compra, error: errorCompra } =
                await this.supabase
                    .from('compras')
                    .insert([compraData])
                    .select()
                    .single();

            if (errorCompra || !compra) {
                throw errorCompra ||
                    new Error('No se pudo registrar la compra.');
            }

            // Asociar los detalles al ID de la compra generada
            const detallesCompra = detalles.map(detalle => ({
                ...detalle,
                compraId: compra.id
            }));

            // Guardar los detalles de la compra
            const { error: errorDetalles } =
                await this.supabase
                    .from('detalleCompras')
                    .insert(detallesCompra);

            if (errorDetalles) {
                console.error(
                    'Compra registrada sin detalles. ID:',
                    compra.id
                );

                throw errorDetalles;
            }

            console.log('Compra registrada correctamente:', compra);
            console.log('Detalles registrados:', detallesCompra);

            // Confirmar únicamente si se guardaron los detalles
            return {
                exito: true,
                codigoQR: codigoQRGenerado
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

            if (edad >= 18 && porcMayorEdad > 0) {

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