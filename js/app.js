// Configuración inicial de la aplicación
document.addEventListener('DOMContentLoaded', function () {
    console.log('Aplicación C. VIP iniciada');

    // Determinar en qué página estamos
    if (window.location.pathname.includes('horario.html') ||
        window.location.pathname.endsWith('horario.html')) {
        // La página de horarios se inicializa automáticamente con ScheduleEditor
        console.log('Inicializando editor de horarios...');

        // Mostrar mensaje de carga mientras se genera el horario con IA
        mostrarCargandoHorario();
    } else {
        // Página principal - inicializar gestor de formularios
        if (typeof initFormManager === 'function') {
            initFormManager();
        }
    }
});

// Utilidad para mostrar estado de carga en horario.html
function mostrarCargandoHorario() {
    const cuerpoHorario = document.getElementById('cuerpoHorario');
    if (cuerpoHorario) {
        cuerpoHorario.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; padding: 40px;">
                    <div style="font-size: 18px; color: var(--text-secondary);">
                        <div>🔄 Generando horario optimizado con IA...</div>
                        <div style="font-size: 14px; margin-top: 10px;">
                            Esto puede tomar unos segundos
                        </div>
                    </div>
                </td>
            </tr>
        `;
    }
}

// Utilidad para formatear fechas
window.formatearFecha = function (fecha) {
    return new Date(fecha).toLocaleDateString('es-ES', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
};

// Utilidad para mostrar notificaciones
window.mostrarNotificacion = function (mensaje, tipo = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification notification-${tipo}`;
    notification.textContent = mensaje;
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 12px 20px;
        background: ${tipo === 'error' ? '#e74c3c' : tipo === 'success' ? '#27ae60' : '#3498db'};
        color: white;
        border-radius: 4px;
        z-index: 10000;
        animation: slideInRight 0.3s ease;
    `;

    document.body.appendChild(notification);

    setTimeout(() => {
        notification.remove();
    }, 3000);
};

// Nueva utilidad para manejar errores de IA
window.manejarErrorIA = function (error) {
    console.error('Error en IA:', error);
    mostrarNotificacion(
        'La IA no pudo generar el horario. Usando algoritmo local...',
        'warning'
    );
};