// ============================================================
// CONFIGURACIÓN — REEMPLAZA CON TUS DATOS REALES
// ============================================================
const SUPABASE_URL = 'https://xxxxxxxxxxxx.supabase.co';
const SUPABASE_ANON_KEY = 'tu_anon_key_aqui';
const BARBER_ID = 'uuid-del-barbero';
const SERVICE_ID = 'uuid-del-servicio';

// Cliente Supabase
const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ============================================================
// UTILIDADES
// ============================================================
function pad(n) { return String(n).padStart(2, '0'); }

function toDateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function mostrarVista(nombre) {
  document.getElementById('vista-reservar').style.display = nombre === 'reservar' ? 'block' : 'none';
  document.getElementById('vista-login').style.display = nombre === 'login' ? 'block' : 'none';
  document.getElementById('vista-panel').style.display = nombre === 'panel' ? 'block' : 'none';
}

// ============================================================
// NAVEGACIÓN ENTRE VISTAS
// ============================================================
document.querySelectorAll('nav a[data-vista]').forEach((a) => {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    mostrarVista(a.dataset.vista);
  });
});

// ============================================================
// LÓGICA DE RESERVA
// ============================================================
let seleccion = null;

async function buscarDisponibilidad() {
  const msg = document.getElementById('msg-reservar');
  msg.textContent = 'Buscando...';
  msg.className = 'msg';

  const from = document.getElementById('from').value;
  const to = document.getElementById('to').value;

  if (!from || !to) {
    msg.textContent = 'Elige un rango de fechas';
    msg.className = 'msg err';
    return;
  }

  // Slots fijos del barbero
  const { data: slots } = await db
    .from('slots')
    .select('start_time')
    .eq('barber_id', BARBER_ID)
    .eq('active', true)
    .order('start_time');

  // Días de la semana que atiende
  const { data: dias } = await db
    .from('availability')
    .select('weekday')
    .eq('barber_id', BARBER_ID);

  const diasActivos = new Set((dias || []).map((d) => d.weekday));

  // Citas ocupadas en el rango
  const { data: citas } = await db
    .from('appointments')
    .select('starts_at')
    .eq('barber_id', BARBER_ID)
    .in('status', ['pendiente', 'confirmada'])
    .gte('starts_at', `${from}T00:00:00`)
    .lte('starts_at', `${to}T23:59:59`);

  const ocupadas = new Set();
  (citas || []).forEach((c) => {
    const d = new Date(c.starts_at);
    ocupadas.add(`${toDateStr(d)}|${pad(d.getHours())}:${pad(d.getMinutes())}`);
  });

  // Construir mapa de días con turnos libres
  const resultado = {};
  const start = new Date(from + 'T00:00:00');
  const end = new Date(to + 'T23:59:59');

  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const fecha = toDateStr(d);
    const wd = d.getDay();

    if (!diasActivos.has(wd)) {
      resultado[fecha] = [];
      continue;
    }

    resultado[fecha] = (slots || [])
      .map((s) => s.start_time.slice(0, 5))
      .filter((h) => !ocupadas.has(`${fecha}|${h}`));
  }

  renderDias(resultado);
  msg.textContent = '';
}

function renderDias(days) {
  const cont = document.getElementById('days-container');
  cont.innerHTML = '';

  Object.entries(days).forEach(([fecha, slots]) => {
    const div = document.createElement('div');
    div.className = 'day';

    const title = document.createElement('div');
    title.className = 'day-title';
    title.textContent = fecha;
    div.appendChild(title);

    if (slots.length === 0) {
      const p = document.createElement('p');
      p.style.color = '#888';
      p.style.fontSize = '13px';
      p.textContent = 'Sin turnos disponibles';
      div.appendChild(p);
    } else {
      const slotsCont = document.createElement('div');
      slotsCont.className = 'slots';

      slots.forEach((hora) => {
        const btn = document.createElement('button');
        btn.className = 'slot';
        btn.textContent = hora;
        btn.onclick = () => seleccionarTurno(fecha, hora, btn);
        slotsCont.appendChild(btn);
      });

      div.appendChild(slotsCont);
    }

    cont.appendChild(div);
  });
}

function seleccionarTurno(fecha, hora, btn) {
  document.querySelectorAll('.slot.selected').forEach((s) => s.classList.remove('selected'));
  btn.classList.add('selected');
  seleccion = { fecha, hora };
  document.getElementById('form-reserva').style.display = 'block';
  document.getElementById('selected-info').textContent = `Reservando: ${fecha} a las ${hora}`;
}

async function confirmarReserva() {
  if (!seleccion) return;

  const msg = document.getElementById('msg-reservar');
  const name = document.getElementById('name').value.trim();
  const email = document.getElementById('email').value.trim();
  const phone = document.getElementById('phone').value.trim();

  if (!name || !email) {
    msg.textContent = 'Nombre y email son obligatorios';
    msg.className = 'msg err';
    return;
  }

  msg.textContent = 'Reservando...';
  msg.className = 'msg';

  const startsAt = new Date(`${seleccion.fecha}T${seleccion.hora}:00`);
  const endsAt = new Date(startsAt.getTime() + 60 * 60 * 1000);

  const { error } = await db.from('appointments').insert({
    barber_id: BARBER_ID,
    service_id: SERVICE_ID,
    client_name: name,
    client_email: email,
    client_phone: phone || null,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    status: 'confirmada',
  });

  if (error) {
    if (error.code === '23505') {
      msg.textContent = '❌ Ese turno acaba de ocuparse. Elige otro.';
    } else {
      msg.textContent = '❌ ' + error.message;
    }
    msg.className = 'msg err';
    return;
  }

  msg.textContent = '✅ Cita reservada. ¡Te esperamos!';
  msg.className = 'msg ok';

  // Quitar el turno de la vista
  document.querySelectorAll('.slot.selected').forEach((s) => s.remove());
  seleccion = null;
  document.getElementById('form-reserva').style.display = 'none';
  document.getElementById('name').value = '';
  document.getElementById('email').value = '';
  document.getElementById('phone').value = '';
}

// ============================================================
// LOGIN DEL BARBERO
// ============================================================
async function login() {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const msg = document.getElementById('msg-login');

  const { error } = await db.auth.signInWithPassword({ email, password });

  if (error) {
    msg.textContent = '❌ ' + error.message;
    msg.className = 'msg err';
    return;
  }

  msg.textContent = '';
  mostrarVista('panel');
  document.getElementById('fecha-panel').value = toDateStr(new Date());
  cargarCitasPanel();
}

async function logout() {
  await db.auth.signOut();
  mostrarVista('reservar');
}

// ============================================================
// PANEL DEL BARBERO
// ============================================================
let citasActuales = [];

async function cargarCitasPanel() {
  const fecha = document.getElementById('fecha-panel').value;
  const msg = document.getElementById('msg-panel');

  const { data, error } = await db
    .from('appointments')
    .select('*, services(name)')
    .eq('barber_id', BARBER_ID)
    .gte('starts_at', `${fecha}T00:00:00`)
    .lte('starts_at', `${fecha}T23:59:59`)
    .order('starts_at');

  if (error) {
    msg.textContent = 'Error: ' + error.message;
    msg.className = 'msg err';
    return;
  }

  citasActuales = data || [];
  renderTablaPanel(citasActuales);
}

function renderTablaPanel(citas) {
  const cont = document.getElementById('tabla-container');

  if (citas.length === 0) {
    cont.innerHTML = '<p style="color:#888;margin-top:16px;">Sin citas para este día</p>';
    return;
  }

  const filas = citas
    .map((c) => {
      const d = new Date(c.starts_at);
      const hora = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
      return `<tr>
        <td>${hora}</td>
        <td>${c.client_name}</td>
        <td>${c.client_phone || '-'}</td>
        <td>${c.services?.name || '-'}</td>
        <td>${c.status}</td>
      </tr>`;
    })
    .join('');

  cont.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Hora</th><th>Cliente</th><th>Teléfono</th>
          <th>Servicio</th><th>Estado</th>
        </tr>
      </thead>
      <tbody>${filas}</tbody>
    </table>
  `;
}

function exportarExcel() {
  if (citasActuales.length === 0) {
    alert('No hay citas para exportar');
    return;
  }

  const datos = citasActuales.map((c) => {
    const d = new Date(c.starts_at);
    return {
      Fecha: toDateStr(d),
      Hora: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
      Cliente: c.client_name,
      Teléfono: c.client_phone || '',
      Email: c.client_email,
      Servicio: c.services?.name || '',
      Estado: c.status,
    };
  });

  const ws = XLSX.utils.json_to_sheet(datos);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Agenda');
  XLSX.writeFile(wb, `agenda-${document.getElementById('fecha-panel').value}.xlsx`);
}

// ============================================================
// ARRANCAR
// ============================================================
window.addEventListener('DOMContentLoaded', async () => {
  // Rango por defecto en la reserva: hoy → hoy + 7
  const hoy = new Date();
  const en7 = new Date(Date.now() + 7 * 86400000);
  document.getElementById('from').value = toDateStr(hoy);
  document.getElementById('to').value = toDateStr(en7);

  // Botones
  document.getElementById('btn-buscar').onclick = buscarDisponibilidad;
  document.getElementById('btn-reservar').onclick = confirmarReserva;
  document.getElementById('btn-login').onclick = login;
  document.getElementById('btn-logout').onclick = (e) => { e.preventDefault(); logout(); };
  document.getElementById('btn-exportar').onclick = exportarExcel;
  document.getElementById('fecha-panel').onchange = cargarCitasPanel;

  // Si ya hay sesión activa, ir directo al panel
  const { data: { session } } = await db.auth.getSession();
  if (session) {
    mostrarVista('panel');
    document.getElementById('fecha-panel').value = toDateStr(new Date());
    cargarCitasPanel();
  }
});