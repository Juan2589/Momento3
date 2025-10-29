/* main.js: Controla login/registro + biblioteca con Open Library API */
/* Coloca este archivo referenciado tanto en index.html como en biblioteca.html */

const API_BASE_SUBJECT = 'https://openlibrary.org/subjects'; // usar: /{subject}.json?limit=...
const API_BASE_SEARCH  = 'https://openlibrary.org/search.json'; // q=...
const COVER_URL = (id, size='M') => `https://covers.openlibrary.org/b/id/${id}-${size}.jpg`;
const FALLBACK_IMG = 'fallback-book.png'; // reemplaza por tu imagen de fallback en la carpeta de proyecto

document.addEventListener('DOMContentLoaded', () => {
  // Elementos comunes si existen en la página actual
  const loginSection = document.getElementById('loginSection');
  const registerSection = document.getElementById('registerSection');
  const btnLogin = document.getElementById('btnLogin');
  const btnRegistrar = document.getElementById('btnRegistrar');
  const linkRegistro = document.getElementById('linkRegistro');
  const volverLogin = document.getElementById('volverLogin');
  const msgError = document.getElementById('msgError');
  const msgRegistro = document.getElementById('msgRegistro');

  // Inicializar usuarios en localStorage si no existen
  if (!localStorage.getItem('usuarios')) {
    const initial = [{ user: 'Juan', pass: 'Juan123' }];
    localStorage.setItem('usuarios', JSON.stringify(initial));
  }

  // --------- Login / Registro (index.html) ----------
  if (loginSection) {
    // evento: mostrar registro
    linkRegistro?.addEventListener('click', () => {
      loginSection.classList.add('hidden');
      registerSection.classList.remove('hidden');
      clearMessages();
    });

    volverLogin?.addEventListener('click', () => {
      registerSection.classList.add('hidden');
      loginSection.classList.remove('hidden');
      clearMessages();
    });

    // iniciar sesión
    btnLogin?.addEventListener('click', () => {
      const user = document.getElementById('user').value.trim();
      const pass = document.getElementById('pass').value.trim();
      const usuarios = JSON.parse(localStorage.getItem('usuarios') || '[]');
      const usuarioValido = usuarios.find(u => u.user === user && u.pass === pass);
      if (usuarioValido) {
        localStorage.setItem('userLogged', JSON.stringify({ user: usuarioValido.user }));
        window.location.href = 'biblioteca.html';
      } else {
        if (msgError) msgError.textContent = 'Usuario o contraseña incorrectos';
      }
    });

    // registrar
    btnRegistrar?.addEventListener('click', () => {
      const newUser = document.getElementById('newUser').value.trim();
      const newPass = document.getElementById('newPass').value.trim();
      if (!newUser || !newPass) {
        if (msgRegistro) msgRegistro.textContent = 'Completa todos los campos';
        return;
      }
      const usuarios = JSON.parse(localStorage.getItem('usuarios') || '[]');
      const existe = usuarios.some(u => u.user === newUser);
      if (existe) {
        if (msgRegistro) msgRegistro.textContent = 'Ese usuario ya existe';
        return;
      }
      usuarios.push({ user: newUser, pass: newPass });
      localStorage.setItem('usuarios', JSON.stringify(usuarios));
      if (msgRegistro) msgRegistro.textContent = '✅ Registro exitoso. Inicia sesión';
      setTimeout(() => {
        registerSection.classList.add('hidden');
        loginSection.classList.remove('hidden');
        if (msgRegistro) msgRegistro.textContent = '';
      }, 900);
    });
  }

  // --------- Biblioteca (biblioteca.html) ----------
  const booksGrid = document.getElementById('booksGrid');
  const status = document.getElementById('status');
  const filterBtns = document.querySelectorAll('.filter-btn');
  const searchInput = document.getElementById('searchInput');
  const searchBtn = document.getElementById('searchBtn');
  const btnSalir = document.getElementById('btnSalir');
  const userGreeting = document.getElementById('userGreeting');
  const sideList = document.getElementById('sideList');
  const btnBiblioteca = document.getElementById('btnBiblioteca');
  const btnPorLeer = document.getElementById('btnPorLeer');
  const btnLeidos = document.getElementById('btnLeidos');

  // datos locales de la app (listas personales)
  let bibliotecaLocal = JSON.parse(localStorage.getItem('bibliotecaArr') || '[]'); // libros en biblioteca
  let porLeerLocal = JSON.parse(localStorage.getItem('porLeerArr') || '[]');
  let leidosLocal = JSON.parse(localStorage.getItem('leidosArr') || '[]');

  // si estamos en la pagina biblioteca.html
  if (booksGrid) {
    // validar sesión
    const userLogged = JSON.parse(localStorage.getItem('userLogged') || 'null');
    if (!userLogged) {
      window.location.href = 'index.html'; // forzar login
      return;
    }
    if (userGreeting) userGreeting.textContent = `Hola, ${userLogged.user}`;

    // eventos logout
    btnSalir?.addEventListener('click', () => {
      localStorage.removeItem('userLogged');
      window.location.href = 'index.html';
    });

    // eventos sidebar listas
    btnBiblioteca?.addEventListener('click', () => renderLocalList('biblioteca'));
    btnPorLeer?.addEventListener('click', () => renderLocalList('porleer'));
    btnLeidos?.addEventListener('click', () => renderLocalList('leidos'));

    // filtros categorias
    let currentCategory = 'all';
    filterBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentCategory = btn.dataset.cat;
        // si es 'all' o un subject, hacemos fetch por categoria
        if (currentCategory === 'all') {
          fetchBooksBySubject('fiction'); // cargar por default fiction cuando 'all'
        } else {
          fetchBooksBySubject(currentCategory);
        }
      });
    });

    // buscador
    searchBtn?.addEventListener('click', () => {
      const q = searchInput.value.trim();
      if (!q) return;
      searchBooks(q);
    });
    searchInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') searchBtn.click();
    });

    // carga inicial
    fetchBooksBySubject('fiction');
    renderSidebarCounts();
  }

  // ------------------ FUNCIONES DE API -------------------
  async function fetchBooksBySubject(subject = 'fiction', limit = 20) {
    // Usa endpoint: /subjects/{subject}.json?limit=...
    if (!status || !booksGrid) return;
    status.textContent = 'Cargando...';
    booksGrid.innerHTML = '';
    try {
      const url = `${API_BASE_SUBJECT}/${encodeURIComponent(subject)}.json?limit=${limit}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Respuesta no OK');
      const data = await res.json();
      // data.works es el array de libros
      const items = data.works || [];
      status.textContent = `${items.length} resultados — categoría: ${subject}`;
      renderBooks(items.map(normalizeWorkToBook));
    } catch (err) {
      console.error(err);
      status.textContent = 'No se pudieron cargar los datos. Intenta más tarde.';
      booksGrid.innerHTML = '';
    }
  }

  async function searchBooks(q, limit = 24) {
    if (!status || !booksGrid) return;
    status.textContent = 'Buscando...';
    booksGrid.innerHTML = '';
    try {
      const url = `${API_BASE_SEARCH}?q=${encodeURIComponent(q)}&limit=${limit}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Response not ok');
      const data = await res.json();
      // search devuelve docs[]
      const docs = data.docs || [];
      status.textContent = `Resultados de búsqueda para "${q}": ${docs.length}`;
      renderBooks(docs.map(normalizeDocToBook));
    } catch (err) {
      console.error(err);
      status.textContent = 'No se pudieron cargar los resultados. Intenta más tarde.';
      booksGrid.innerHTML = '';
    }
  }

  // Cada item que recibimos normalizamos a este objeto simple:
  // { id, title, authors, cover_id, cover_url }
  function normalizeWorkToBook(work) {
    return {
      id: work.key || work.cover_edition_key || `${work.title}-${Math.random()}`,
      title: work.title || 'Sin título',
      authors: (work.authors && work.authors.map(a => a.name)) || [],
      cover_id: work.cover_id || null,
      cover_url: work.cover_id ? COVER_URL(work.cover_id, 'L') : null
    };
  }
  function normalizeDocToBook(doc) {
    return {
      id: doc.key || doc.cover_edition_key || `${doc.title}-${Math.random()}`,
      title: doc.title || 'Sin título',
      authors: (doc.author_name) || [],
      cover_id: doc.cover_i || null,
      cover_url: doc.cover_i ? COVER_URL(doc.cover_i, 'L') : null
    };
  }

  // ------------------ RENDERIZADO -------------------
  function renderBooks(books = []) {
    booksGrid.innerHTML = '';
    if (!books.length) {
      booksGrid.innerHTML = `<div class="card"><p class="book-title">No se encontraron libros</p></div>`;
      return;
    }
    books.forEach(book => {
      const card = document.createElement('article');
      card.className = 'card';

      const img = document.createElement('img');
      img.className = 'book-img';
      img.alt = book.title;
      img.src = book.cover_url || FALLBACK_IMG;
      img.onerror = () => img.src = FALLBACK_IMG;

      const t = document.createElement('h4');
      t.className = 'book-title';
      t.textContent = book.title;

      const a = document.createElement('p');
      a.className = 'book-author';
      a.textContent = book.authors.length ? book.authors.join(', ') : 'Autor desconocido';

      // acciones
      const actions = document.createElement('div');
      actions.className = 'row-actions';

      const btnAdd = document.createElement('button');
      btnAdd.className = 'small-btn primary';
      btnAdd.textContent = 'Agregar';
      btnAdd.title = 'Agregar a tu biblioteca';
      btnAdd.addEventListener('click', () => {
        addToBiblioteca(book);
      });

      const btnPorLeer = document.createElement('button');
      btnPorLeer.className = 'small-btn ghost';
      btnPorLeer.textContent = 'Por leer';
      btnPorLeer.addEventListener('click', () => {
        addToPorLeer(book);
      });

      actions.appendChild(btnAdd);
      actions.appendChild(btnPorLeer);

      card.appendChild(img);
      card.appendChild(t);
      card.appendChild(a);
      card.appendChild(actions);

      booksGrid.appendChild(card);
    });
  }

  // ------------------ LISTAS LOCALES -------------------
  function addToBiblioteca(book) {
    if (bibliotecaLocal.some(b => b.id === book.id)) {
      alert('Ese libro ya está en tu biblioteca');
      return;
    }
    bibliotecaLocal.push(book);
    localStorage.setItem('bibliotecaArr', JSON.stringify(bibliotecaLocal));
    renderSidebarCounts();
    alert(`"${book.title}" agregado a tu biblioteca`);
  }
  function addToPorLeer(book) {
    if (porLeerLocal.some(b => b.id === book.id)) {
      alert('Ese libro ya está en tu lista Por leer');
      return;
    }
    porLeerLocal.push(book);
    localStorage.setItem('porLeerArr', JSON.stringify(porLeerLocal));
    renderSidebarCounts();
    alert(`"${book.title}" agregado a Por leer`);
  }
  function addToLeidos(book) {
    if (leidosLocal.some(b => b.id === book.id)) {
      alert('Ese libro ya está en tu lista Leídos');
      return;
    }
    leidosLocal.push(book);
    localStorage.setItem('leidosArr', JSON.stringify(leidosLocal));
    renderSidebarCounts();
    alert(`"${book.title}" marcado como Leído`);
  }

  function renderSidebarCounts() {
    if (!sideList) return;
    sideList.innerHTML = `
      <div>En biblioteca: ${bibliotecaLocal.length}</div>
      <div>Por leer: ${porLeerLocal.length}</div>
      <div>Leídos: ${leidosLocal.length}</div>
    `;
  }

  function renderLocalList(type) {
    const map = { biblioteca: bibliotecaLocal, porleer: porLeerLocal, leidos: leidosLocal };
    let arr = [];
    if (type === 'biblioteca') arr = bibliotecaLocal;
    if (type === 'porleer') arr = porLeerLocal;
    if (type === 'leidos') arr = leidosLocal;
    status.textContent = `${arr.length} en tu lista: ${type}`;
    renderBooks(arr);
    // añadir botón para marcar leido si es porleer/biblioteca
    // en el renderBooks ya está "Agregar" y "Por leer" — aquí podríamos extender si quieres
  }

  // ------------------ util -------------------
  function clearMessages(){
    if (msgError) msgError.textContent = '';
    if (msgRegistro) msgRegistro.textContent = '';
  }

});
