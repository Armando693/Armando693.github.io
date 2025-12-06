// Gestor de formularios dinámicos
function initFormManager() {
    const btnGenerarForms = document.getElementById('btnGenerarFormularios');
    const btnGenerarHorario = document.getElementById('btnGenerarHorario');
    const numPeliculasInput = document.getElementById('numeroPeliculas');
    const peliculasSection = document.getElementById('peliculasSection');
    const formulariosContainer = document.getElementById('formulariosPeliculas');

    btnGenerarForms.addEventListener('click', generarFormulariosPeliculas);
    btnGenerarHorario.addEventListener('click', generarHorario);
}

function generarFormulariosPeliculas() {
    const numPeliculas = parseInt(document.getElementById('numeroPeliculas').value);
    const formulariosContainer = document.getElementById('formulariosPeliculas');
    const peliculasSection = document.getElementById('peliculasSection');

    // Limpiar formularios existentes
    formulariosContainer.innerHTML = '';

    // Generar nuevos formularios
    for (let i = 0; i < numPeliculas; i++) {
        const template = document.getElementById('templatePelicula');
        const clone = template.content.cloneNode(true);
        const peliculaForm = clone.querySelector('.pelicula-form');

        // Actualizar índices y IDs
        peliculaForm.setAttribute('data-index', i);
        peliculaForm.querySelector('.pelicula-numero').textContent = i + 1;

        // Actualizar todos los inputs con el índice correcto
        const inputs = peliculaForm.querySelectorAll('input, select, label');
        inputs.forEach(element => {
            if (element.id) element.id = element.id.replace('_0', `_${i}`);
            if (element.htmlFor) element.htmlFor = element.htmlFor.replace('_0', `_${i}`);
            if (element.name) element.name = element.name.replace('[0]', `[${i}]`);
        });

        formulariosContainer.appendChild(peliculaForm);
    }

    // Mostrar sección de películas
    peliculasSection.style.display = 'block';
}

function removePeliculaForm(button) {
    const peliculaForm = button.closest('.pelicula-form');
    peliculaForm.remove();
    actualizarNumeracion();
}

function actualizarNumeracion() {
    const forms = document.querySelectorAll('.pelicula-form');
    forms.forEach((form, index) => {
        form.setAttribute('data-index', index);
        form.querySelector('.pelicula-numero').textContent = index + 1;
    });
}

function generarHorario() {
    // Validar formularios
    if (!validarFormularios()) {
        alert('Por favor, complete todos los campos requeridos correctamente.');
        return;
    }

    // Recopilar datos
    const configData = {
        horaApertura: document.getElementById('horaApertura').value,
        horaCierre: document.getElementById('horaCierre').value,
        numeroPeliculas: document.getElementById('numeroPeliculas').value
    };

    const peliculasData = recopilarDatosPeliculas();
    const diaSeleccionado = "Jueves"; // Ejemplo fijo

    // Mostrar mensaje de carga
    mostrarMensajeCarga();

    // Guardar datos para la siguiente página
    const datosCompletos = {
        config: configData,
        peliculas: peliculasData,
        diaSeleccionado: diaSeleccionado
    };

    localStorage.setItem('cineData', JSON.stringify(datosCompletos));

    // Redirigir a la página de horarios
    window.location.href = 'horarios.html';
}

function mostrarMensajeCarga() {
    const btnGenerar = document.getElementById('btnGenerarHorario');
    const textoOriginal = btnGenerar.textContent;

    btnGenerar.textContent = '🔄 Generando con IA...';
    btnGenerar.disabled = true;

    // Restaurar después de 2 segundos (por si hay error en la redirección)
    setTimeout(() => {
        btnGenerar.textContent = textoOriginal;
        btnGenerar.disabled = false;
    }, 2000);
}

function recopilarDatosPeliculas() {
    const peliculas = [];
    const forms = document.querySelectorAll('.pelicula-form');

    forms.forEach(form => {
        const index = form.getAttribute('data-index');

        // Obtener el formato seleccionado (radio button)
        const formatoSeleccionado = form.querySelector('input[name="peliculas\\[' + index + '\\]\\.formatos"]:checked');

        // Obtener la versión seleccionada (radio button)
        const versionSeleccionada = form.querySelector('input[name="peliculas\\[' + index + '\\]\\.version"]:checked');

        const pelicula = {
            titulo: document.getElementById(`titulo_${index}`).value,
            duracion: parseInt(document.getElementById(`duracion_${index}`).value),
            clasificacion: document.getElementById(`clasificacion_${index}`).value,
            generos: Array.from(form.querySelectorAll('input[name="peliculas\\[' + index + '\\]\\.generos"]:checked'))
                .map(cb => cb.value),
            formatos: formatoSeleccionado ? formatoSeleccionado.value : '',
            version: versionSeleccionada ? versionSeleccionada.value : '',
            popularidad: parseInt(document.getElementById(`popularidad_${index}`).value),
            salasAsignadas: Array.from(
                form.querySelectorAll(`input[name="peliculas[${index}].salasAsignadas"]:checked`)
            ).map(cb => parseInt(cb.value))

        };

        peliculas.push(pelicula);
    });

    return peliculas;
}

function validarFormularios() {
    const forms = document.querySelectorAll('.pelicula-form');

    for (let form of forms) {
        const requiredInputs = form.querySelectorAll('input[required], select[required]');
        for (let input of requiredInputs) {
            if (!input.value.trim()) {
                return false;
            }
        }

        // Validar que al menos un género esté seleccionado
        const generos = form.querySelectorAll('input[name*="generos"]:checked');
        if (generos.length === 0) {
            console.log('No hay géneros seleccionados');
            return false;
        }

        // Validar que un formato esté seleccionado (radio button)
        const formato = form.querySelector('input[name*="formatos"]:checked');
        if (!formato) {
            console.log('No hay formato seleccionado');
            return false;
        }

        // Validar que una versión esté seleccionada (radio button)
        const version = form.querySelector('input[name*="version"]:checked');
        if (!version) {
            console.log('No hay versión seleccionada');
            return false;
        }

        // Validar que al menos una sala esté seleccionada (checkboxes)
        const salas = form.querySelectorAll('input[name*="salasAsignadas"]:checked');
        if (salas.length === 0) {
            console.log('No hay salas asignadas seleccionadas');
            return false;
        }
    }

    return true;
}

// Exportar funciones para uso global
window.initFormManager = initFormManager;
window.removePeliculaForm = removePeliculaForm;

// Agregar al final de formManager.js
function initResponsiveBehavior() {
    // Ajustar el grid de formularios según el tamaño de pantalla
    function adjustFormGrid() {
        const formGrids = document.querySelectorAll('.form-grid');
        const screenWidth = window.innerWidth;

        formGrids.forEach(grid => {
            if (screenWidth < 480) {
                grid.style.gridTemplateColumns = '1fr';
            } else if (screenWidth < 768) {
                grid.style.gridTemplateColumns = 'repeat(auto-fit, minmax(250px, 1fr))';
            } else {
                grid.style.gridTemplateColumns = 'repeat(auto-fit, minmax(300px, 1fr))';
            }
        });
    }

    // Ajustar inicialmente y en redimensionamiento
    adjustFormGrid();
    window.addEventListener('resize', adjustFormGrid);
}

// Llamar en initFormManager
function initFormManager() {
    const btnGenerarForms = document.getElementById('btnGenerarFormularios');
    const btnGenerarHorario = document.getElementById('btnGenerarHorario');

    btnGenerarForms.addEventListener('click', generarFormulariosPeliculas);
    btnGenerarHorario.addEventListener('click', generarHorario);

    initResponsiveBehavior();
}