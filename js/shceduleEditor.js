// scheduleEditor.optimized.js
// Versión optimizada y corregida del editor de horarios

class ScheduleEditor {
    constructor() {
        this.horarioActual = [];
        this.peliculas = [];
        this.config = {};
        this.diaSeleccionado = 'Lunes';

        this.modoEdicion = false;
        this.funcionEditando = null;
        this.funcionSeleccionada = null;

        // Inicializar arreglo de errores para evitar errores al llamar actualizarUI
        this.errores = [];

        // Inicializar después de construir la instancia
        this.init();
    }

    async init() {
        // Esperar a cargar datos (si genera IA, es async)
        await this.cargarDatos();

        // Renderizar y enlazar eventos una vez cargado el horario
        this.renderizarHorario();
        this.inicializarEventListeners();
        this.actualizarValidacion(); // calcula errores y llena lista
        this.actualizarUI();
    }

    async cargarDatos() {
        const datosGuardados = localStorage.getItem('cineData');
        if (!datosGuardados) {
            return;
        }

        try {
            const data = JSON.parse(datosGuardados);
            this.peliculas = data.peliculas || [];
            this.config = data.config || {};
            this.diaSeleccionado = data.diaSeleccionado || this.diaSeleccionado;

            if (data.horarioGenerado && Array.isArray(data.horarioGenerado) && data.horarioGenerado.length) {

                this.horarioActual = data.horarioGenerado;

                this.horarioActual = this.horarioActual.map(f => ({
                    ...f,
                    sala: Number(f.sala)
                }));

            } else {

                if (typeof window.generarHorarioDiaIA === 'function') {
                    try {
                        this.horarioActual = await window.generarHorarioDiaIA(
                            this.config,
                            this.peliculas,
                            this.diaSeleccionado
                        );

                        this.horarioActual = this.horarioActual.map(f => ({
                            ...f,
                            sala: Number(f.sala)
                        }));

                        this.guardarDatos();
                        if (typeof window.mostrarNotificacion === 'function') {
                            window.mostrarNotificacion(`Horario para ${this.diaSeleccionado} generado con IA`, 'success');
                        }

                    } catch (err) {
                        console.error('Error generando horario con IA:', err);

                        if (typeof window.manejarErrorIA === 'function') window.manejarErrorIA(err);

                        if (typeof ScheduleGenerator === 'function') {
                            const generador = new ScheduleGenerator(this.config, this.peliculas);
                            this.horarioActual = generador.generarHorarioDiaLocal(this.diaSeleccionado);

                            // ⭐ Y también aquí
                            this.horarioActual = this.horarioActual.map(f => ({
                                ...f,
                                sala: Number(f.sala)
                            }));

                            this.guardarDatos();
                        }
                    }
                }
            }
        } catch (err) {
            console.error('Error leyendo cineData:', err);
        }
    }

    guardarDatos() {
        const datosCompletos = {
            config: this.config,
            peliculas: this.peliculas,
            diaSeleccionado: this.diaSeleccionado,
            horarioGenerado: this.horarioActual
        };
        localStorage.setItem('cineData', JSON.stringify(datosCompletos));
    }

    inicializarEventListeners() {
        const el = id => document.getElementById(id);

        const btnEditar = el('btnEditar');
        const btnExportar = el('btnExportar');
        const btnVolver = el('btnVolver');
        const cuerpo = el('cuerpoHorario');

        if (btnEditar) btnEditar.addEventListener('click', () => this.toggleModoEdicion());
        if (btnExportar) btnExportar.addEventListener('click', () => this.exportarHorario());
        if (btnVolver) btnVolver.addEventListener('click', () => this.volverAlInicio());

        if (cuerpo) {
            // Delegación de eventos para editar/eliminar por fila
            cuerpo.addEventListener('click', (e) => {
                const fila = e.target.closest('tr');
                if (!fila || !fila.dataset) return;
                const funcionId = fila.dataset.funcionId;

                if (e.target.classList.contains('btn-edit')) {
                    this.abrirModalEdicion(funcionId);
                } else if (e.target.classList.contains('btn-delete')) {
                    this.eliminarFuncion(funcionId);
                } else if (this.modoEdicion) {
                    this.abrirModalEdicion(funcionId);
                }
            });
        }

        // Modal: escucha cambios para recalcular fin y conflictos
        const modalPelicula = el('modalPelicula');
        const modalInicio = el('modalInicio');
        const modalSala = el('modalSala');
        if (modalPelicula) modalPelicula.addEventListener('change', () => { this.actualizarInfoPeliculaModal(); this.verificarYMostrarConflictosModal(); });
        if (modalInicio) modalInicio.addEventListener('change', () => { this.calcularFinModal(); this.verificarYMostrarConflictosModal(); });
        if (modalSala) modalSala.addEventListener('change', () => { this.verificarYMostrarConflictosModal(); });
    }

    renderizarHorario() {
        const cuerpo = document.getElementById('cuerpoHorario');
        if (!cuerpo) return;
        cuerpo.innerHTML = '';

        if (!Array.isArray(this.horarioActual)) this.horarioActual = [];

        // Ordenar por día y por hora inicio
        const horarioPorDia = this.agruparPorDia(this.horarioActual);
        Object.keys(horarioPorDia).forEach(dia => {
            // Ordenar funciones por inicio
            const funciones = horarioPorDia[dia].slice().sort((a, b) => this.compararHoras(a.inicio, b.inicio));
            funciones.forEach(funcion => {
                const fila = this.crearFilaFuncion(funcion);
                cuerpo.appendChild(fila);
            });
        });

        this.actualizarValidacion();
        this.actualizarUI();
    }

    agruparPorDia(horario) {
        return horario.reduce((grupos, funcion) => {
            const dia = funcion.dia || this.diaSeleccionado || 'Lunes';
            if (!grupos[dia]) grupos[dia] = [];
            grupos[dia].push(funcion);
            return grupos;
        }, {});
    }

    crearFilaFuncion(funcion) {
        const fila = document.createElement('tr');
        fila.dataset.funcionId = funcion.id;
        fila.id = `fila-${funcion.id}`;

        const conflictos = this.verificarConflictos(funcion);
        if (conflictos.length > 0) fila.classList.add('conflict');

        fila.innerHTML = `
            <td>${funcion.inicio}</td>
            <td>${funcion.fin}</td>
            <td>Sala ${funcion.sala}</td>
            <td>
                <strong>${funcion.pelicula}</strong><br>
                <small style="color: var(--text-secondary);">${funcion.clasificacion} • ${Array.isArray(funcion.generos) ? funcion.generos.join(', ') : funcion.generos}</small>
            </td>
            <td>${funcion.formato || ''}</td>
            <td>${funcion.version || ''}</td>
            <td class="acciones-cell">
                <button class="btn-action btn-edit" title="Editar función">✏️</button>
                <button class="btn-action btn-delete" title="Eliminar función">🗑️</button>
            </td>
        `;
        return fila;
    }

    toggleModoEdicion() {
        this.modoEdicion = !this.modoEdicion;
        document.body.classList.toggle('modo-edicion', this.modoEdicion);

        const btnEditar = document.getElementById('btnEditar');
        if (btnEditar) {
            btnEditar.textContent = this.modoEdicion ? '✅ Finalizar Edición' : '✏️ Modo Edición';
            btnEditar.classList.toggle('btn-success', this.modoEdicion);
            btnEditar.classList.toggle('btn-primary', !this.modoEdicion);
        }
        this.actualizarUI();
    }

    abrirModalEdicion(funcionId) {
        this.funcionEditando = this.horarioActual.find(f => f.id === funcionId);
        if (!this.funcionEditando) return;
        this.funcionSeleccionada = funcionId;

        this.llenarModal();
        this.mostrarModal();
        this.actualizarUI();
    }

    llenarModal() {
        const funcion = this.funcionEditando;
        if (!funcion) return;

        const selectPelicula = document.getElementById('modalPelicula');
        if (selectPelicula) {
            selectPelicula.innerHTML = '<option value="">Seleccionar película</option>';
            this.peliculas.forEach(pelicula => {
                const option = document.createElement('option');
                option.value = pelicula.titulo;
                option.textContent = pelicula.titulo;
                option.selected = pelicula.titulo === funcion.pelicula;
                selectPelicula.appendChild(option);
            });
        }

        const setIf = (id, value) => { const el = document.getElementById(id); if (el) el.value = value; };
        setIf('modalSala', funcion.sala);
        setIf('modalInicio', funcion.inicio);
        setIf('modalFormato', funcion.formato || '');
        setIf('modalVersion', funcion.version || '');

        this.calcularFinModal();
        this.actualizarInfoPeliculaModal();
        this.verificarYMostrarConflictosModal();
    }

    actualizarInfoPeliculaModal() {
        const tituloPelicula = (document.getElementById('modalPelicula') || {}).value;
        const pelicula = this.peliculas.find(p => p.titulo === tituloPelicula);
        const infoContainer = document.getElementById('infoPeliculaModal');

        if (pelicula && infoContainer) {
            document.getElementById('modalDuracion').textContent = pelicula.duracion;
            document.getElementById('modalClasificacion').textContent = pelicula.clasificacion;
            document.getElementById('modalGeneros').textContent = pelicula.generos.join(', ');
            document.getElementById('modalPopularidad').textContent = pelicula.popularidad;
            infoContainer.style.display = 'block';
        } else if (infoContainer) {
            infoContainer.style.display = 'none';
        }
    }

    calcularFinModal() {
        const inicio = (document.getElementById('modalInicio') || {}).value;
        const tituloPelicula = (document.getElementById('modalPelicula') || {}).value;
        const pelicula = this.peliculas.find(p => p.titulo === tituloPelicula);

        if (inicio && pelicula) {
            const [horas, minutos] = inicio.split(':').map(Number);
            const totalMinutos = horas * 60 + minutos + pelicula.duracion;
            const finHoras = Math.floor(totalMinutos / 60) % 24;
            const finMinutos = totalMinutos % 60;
            const horaFin = `${finHoras.toString().padStart(2, '0')}:${finMinutos.toString().padStart(2, '0')}`;
            const elFin = document.getElementById('modalFin');
            if (elFin) elFin.value = horaFin;
        }
    }

    verificarYMostrarConflictosModal() {
        const conflictosContainer = document.getElementById('conflictosModal');
        const nuevaFuncion = this.obtenerDatosModal();
        const conflictos = this.verificarConflictos(nuevaFuncion, this.funcionEditando?.id);

        if (conflictosContainer) {
            if (conflictos.length > 0) {
                conflictosContainer.innerHTML = conflictos.map(c => `<div class="conflicto-item">⚠️ ${c}</div>`).join('');
                conflictosContainer.style.display = 'block';
            } else {
                conflictosContainer.style.display = 'none';
                conflictosContainer.innerHTML = '';
            }
        }
    }

    obtenerDatosModal() {
        const getText = id => (document.getElementById(id) || {}).value || '';
        const getSpanText = id => (document.getElementById(id) || {}).textContent || '';

        return {
            id: this.funcionEditando?.id || this.generarIdUnico(),
            dia: this.funcionEditando?.dia || this.diaSeleccionado || 'Lunes',
            inicio: getText('modalInicio'),
            fin: getText('modalFin'),
            sala: parseInt(getText('modalSala')) || 1,
            pelicula: getText('modalPelicula'),
            formato: getText('modalFormato') || '',
            version: getText('modalVersion') || '',
            duracion: parseInt(getSpanText('modalDuracion')) || 120,
            clasificacion: getSpanText('modalClasificacion') || 'A',
            generos: (getSpanText('modalGeneros') || '').split(',').map(s => s.trim()).filter(Boolean),
            popularidad: parseInt(getSpanText('modalPopularidad')) || 5
        };
    }

    verificarConflictos(funcion, funcionIdExcluir = null) {
        const conflictos = [];
        const tiempoMinimo = 35; // minutos entre funciones en la misma sala

        this.horarioActual.forEach(otraFuncion => {
            if (otraFuncion.id === funcionIdExcluir) return;

            // Mismo día y misma sala
            if (otraFuncion.sala === funcion.sala && otraFuncion.dia === funcion.dia) {
                if (this.horariosSeSuperponen(funcion, otraFuncion)) {
                    conflictos.push(`Superposición con ${otraFuncion.pelicula} en Sala ${otraFuncion.sala}`);
                }

                const finA = this.horaAMinutos(otraFuncion.fin);
                const inicioB = this.horaAMinutos(funcion.inicio);
                if (Math.abs(inicioB - finA) < tiempoMinimo) {
                    conflictos.push(`Tiempo insuficiente entre funciones en Sala ${funcion.sala}`);
                }
            }

            // Clasificación 'D' antes de las 18:00
            if (funcion.clasificacion === 'D' && this.compararHoras(funcion.inicio, '18:00') < 0) {
                conflictos.push('Película para adultos antes de las 18:00');
            }
        });

        return conflictos;
    }

    horariosSeSuperponen(funcionA, funcionB) {
        const inicioA = this.horaAMinutos(funcionA.inicio);
        const finA = this.horaAMinutos(funcionA.fin);
        const inicioB = this.horaAMinutos(funcionB.inicio);
        const finB = this.horaAMinutos(funcionB.fin);
        return (inicioA < finB && finA > inicioB);
    }

    tiempoEntreFuncionesInsuficiente(funcionA, funcionB) {
        const tiempoMinimo = 35;
        const finA = this.horaAMinutos(funcionA.fin);
        const inicioB = this.horaAMinutos(funcionB.inicio);
        const diferencia = Math.abs(inicioB - finA);
        return diferencia < tiempoMinimo;
    }

    horaAMinutos(hora) {
        const [h, m] = (hora || '00:00').split(':').map(Number);
        return h * 60 + m;
    }

    compararHoras(h1, h2) {
        return this.horaAMinutos(h1) - this.horaAMinutos(h2);
    }

    guardarCambios() {
        const nuevaFuncion = this.obtenerDatosModal();
        const conflictos = this.verificarConflictos(nuevaFuncion, this.funcionEditando?.id);

        if (conflictos.length > 0 && !confirm('Existen conflictos. ¿Desea guardar de todos modos?')) {
            return;
        }

        if (this.funcionEditando) {
            const index = this.horarioActual.findIndex(f => f.id === this.funcionEditando.id);
            if (index !== -1) this.horarioActual[index] = nuevaFuncion;
        } else {
            this.horarioActual.push(nuevaFuncion);
        }

        this.guardarDatos();
        this.renderizarHorario();
        this.cerrarModal();
    }

    eliminarFuncion(funcionId = null) {
        const id = funcionId || this.funcionEditando?.id;
        if (!id) return;
        if (!confirm('¿Está seguro de que desea eliminar esta función?')) return;

        this.horarioActual = this.horarioActual.filter(f => f.id !== id);
        this.guardarDatos();
        this.renderizarHorario();
        if (this.funcionEditando) this.cerrarModal();
    }

    ajustarAutomatico() {
        const funcionModal = this.obtenerDatosModal();
        const ajustes = this.calcularAjusteAutomatico(funcionModal);

        if (ajustes) {
            document.getElementById('modalInicio').value = ajustes.inicio;
            document.getElementById('modalSala').value = ajustes.sala;
            this.calcularFinModal();
            this.verificarYMostrarConflictosModal();
        } else {
            alert('No se pudo encontrar un ajuste automático sin conflictos.');
        }
    }

    calcularAjusteAutomatico(funcion) {
        const salas = [1, 2, 3, 4];
        const incrementos = [0, 15, 30, 45, 60];

        for (let sala of salas) {
            for (let inc of incrementos) {
                const nuevoInicio = this.sumarMinutosAHora(funcion.inicio, inc);
                const funcionAjustada = {
                    ...funcion,
                    sala,
                    inicio: nuevoInicio,
                    fin: this.sumarMinutosAHora(nuevoInicio, funcion.duracion)
                };
                const conflictos = this.verificarConflictos(funcionAjustada, funcion.id);
                if (conflictos.length === 0) return { inicio: nuevoInicio, sala };
            }
        }
        return null;
    }

    sumarMinutosAHora(hora, minutos) {
        const [horas, minutosActual] = (hora || '00:00').split(':').map(Number);
        const totalMinutos = horas * 60 + minutosActual + minutos;
        const nuevasHoras = Math.floor(totalMinutos / 60) % 24;
        const nuevosMinutos = totalMinutos % 60;
        return `${nuevasHoras.toString().padStart(2, '0')}:${nuevosMinutos.toString().padStart(2, '0')}`;
    }

    exportarHorario() {
        // Crear un arreglo con formato tabular para Excel
        const datosTabla = this.horarioActual.map(f => ({
            Sala: f.sala,
            Película: f.pelicula,
            Inicio: f.inicio,
            Fin: f.fin,
            Formato: f.formato,
            Versión: f.version,
        }));

        // Crear libro de Excel
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(datosTabla);

        // Establecer ancho de columnas
        const columnWidths = [
            { wch: 8 },  // Sala
            { wch: 30 }, // Película
            { wch: 10 }, // Inicio
            { wch: 10 }, // Fin
            { wch: 10 }, // Formato
            { wch: 15 }, // Versión
        ];
        ws['!cols'] = columnWidths;

        // Agregar hoja al libro
        XLSX.utils.book_append_sheet(wb, ws, "Horario");

        // Descargar archivo
        const nombreArchivo = `horario-cine-${new Date().toISOString().split('T')[0]}.xlsx`;
        XLSX.writeFile(wb, nombreArchivo);
    }


    volverAlInicio() {
        if (confirm('¿Desea volver al inicio? Los cambios no guardados se perderán.')) {
            window.location.href = 'index.html';
        }
    }

    mostrarModal() {
        const modal = document.getElementById('modalEdicion');
        if (modal) modal.style.display = 'block';
    }

    cerrarModal() {
        const modal = document.getElementById('modalEdicion');
        if (modal) modal.style.display = 'none';
        this.funcionEditando = null;
        this.funcionSeleccionada = null;
        this.actualizarUI();
    }

    // UI helpers --------------------------------------------------------------
    actualizarUI() {
        // Botón edición y clase body
        const btnEditar = document.getElementById('btnEditar');
        if (btnEditar) {
            btnEditar.textContent = this.modoEdicion ? '✅ Finalizar Edición' : '✏️ Modo Edición';
            btnEditar.classList.toggle('btn-success', this.modoEdicion);
            btnEditar.classList.toggle('btn-primary', !this.modoEdicion);
        }
        document.body.classList.toggle('modo-edicion', this.modoEdicion);

        // Estado de validación
        const estadoEl = document.getElementById('estadoValidacion');
        if (estadoEl) {
            estadoEl.classList.remove('valid', 'warning', 'error');
            if (!this.errores || this.errores.length === 0) {
                estadoEl.textContent = '✔ Sin conflictos';
                estadoEl.classList.add('valid');
            } else {
                estadoEl.textContent = `⚠ ${this.errores.length} conflicto(s)`;
                estadoEl.classList.add('warning');
            }
        }

        // Mostrar/ocultar sección conflictos
        const sectionConf = document.getElementById('conflictosSection');
        const listaConf = document.getElementById('listaConflictos');
        if (this.errores && this.errores.length > 0) {
            if (sectionConf) sectionConf.style.display = 'block';
            if (listaConf) listaConf.innerHTML = this.errores.map(e => `<div class="conflict-item">${e.mensaje}</div>`).join('');
        } else {
            if (sectionConf) sectionConf.style.display = 'none';
            if (listaConf) listaConf.innerHTML = '';
        }

        // Resaltar fila editada
        document.querySelectorAll('#cuerpoHorario tr').forEach(r => r.classList.remove('editing'));
        if (this.funcionSeleccionada) {
            const fila = document.getElementById(`fila-${this.funcionSeleccionada}`);
            if (fila) fila.classList.add('editing');
        }
    }

    actualizarValidacion() {
        // Reconstruir lista de errores desde cero
        this.errores = [];
        this.horarioActual.forEach(funcion => {
            const conflictos = this.verificarConflictos(funcion);
            conflictos.forEach(msg => this.errores.push({ mensaje: `${funcion.dia} - ${funcion.inicio} - Sala ${funcion.sala}: ${msg}`, tipo: 'advertencia' }));
        });

        // Actualizar UI luego de calcular errores
        this.actualizarUI();
    }

    mostrarConflictosDetallados() {
        const lista = document.getElementById('listaConflictos');
        if (!lista) return;
        lista.innerHTML = '';
        this.errores.forEach(err => {
            const item = document.createElement('div');
            item.className = 'conflict-item';
            item.textContent = err.mensaje;
            lista.appendChild(item);
        });
    }

    generarIdUnico() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }
}

// Inicialización
document.addEventListener('DOMContentLoaded', function () {
    window.scheduleEditor = new ScheduleEditor();
});

// Funciones globales para el modal (compatibilidad)
window.actualizarInfoPeliculaModal = function () {
    if (window.scheduleEditor) {
        window.scheduleEditor.actualizarInfoPeliculaModal();
        window.scheduleEditor.verificarYMostrarConflictosModal();
    }
};

window.calcularFinModal = function () {
    if (window.scheduleEditor) {
        window.scheduleEditor.calcularFinModal();
        window.scheduleEditor.verificarYMostrarConflictosModal();
    }
};

window.guardarCambios = function () {
    if (window.scheduleEditor) window.scheduleEditor.guardarCambios();
};

window.eliminarFuncion = function () {
    if (window.scheduleEditor) window.scheduleEditor.eliminarFuncion();
};

window.ajustarAutomatico = function () {
    if (window.scheduleEditor) window.scheduleEditor.ajustarAutomatico();
};

window.cerrarModal = function () {
    if (window.scheduleEditor) window.scheduleEditor.cerrarModal();
};