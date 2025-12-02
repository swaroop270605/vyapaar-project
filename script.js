// ==========================================
// 1. INITIALIZATION & EVENT LISTENERS
// ==========================================
document.addEventListener('DOMContentLoaded', function () {
    const bodyId = document.body.id;

    // Do NOT show logged-in nav on the pure home page
    if (bodyId !== 'home-page') {
        checkAuthStateAndNav();
    }

    createHomeButton();
    initializeSearchBar();

    // Customer pages
    if (bodyId === 'dashboard-page') initializeDashboard();
    if (bodyId === 'cart-page') displayCartItems();
    if (bodyId === 'payment-page') initializePaymentPage();
    if (bodyId === 'product-detail-page') initializeProductDetailPageWithRecs();
    if (bodyId === 'search-results-page') initializeSearchPage();
    if (bodyId === 'category-page') initializeCategoryPage();
    if (bodyId === 'history-page') initializePurchaseHistory();

    // Stand-alone category pages
    if (bodyId === 'farm-produce-page') {
        displayCategoryProducts('Farm Produce', 'default');
    }
    if (bodyId === 'artisan-foods-page') {
        displayCategoryProducts('Artisan Foods', 'default');
    }

    // Seller page
    if (bodyId === 'seller-dashboard-page') initializeSellerDashboard();

    // Admin pages (share id="admin-page")
    if (bodyId === 'admin-page') {
        checkAdminAuth();

        if (document.getElementById('admin-stats')) {
            loadAdminDashboardStats();
        }
        if (document.getElementById('users-table')) {
            loadAdminUsersTable('customer');
            document.getElementById('btn-customer-users')?.addEventListener('click', () => loadAdminUsersTable('customer'));
            document.getElementById('btn-seller-users')?.addEventListener('click', () => loadAdminUsersTable('seller'));
        }
        if (document.getElementById('seller-product-accordion')) {
            buildSellerProductAccordion();
        }
        if (document.getElementById('orders-table')) {
            loadAdminOrdersTable();
        }
    }

    // Admin sales analytics page
    if (bodyId === 'admin-sales-page') {
        checkAdminAuth();
        loadAdminSellerSales();
    }

    // Forms
    const forms = [
        { id: 'register-customer-form', handler: (e) => handleRegister(e, 'customer') },
        { id: 'register-seller-form', handler: (e) => handleRegister(e, 'seller') },
        { id: 'login-customer-form', handler: handleLogin },
        { id: 'login-seller-form', handler: handleLogin },
        { id: 'add-product-form', handler: handleProductUpload }
    ];
    forms.forEach(f => {
        const el = document.getElementById(f.id);
        if (el) el.addEventListener('submit', f.handler);
    });

    // Place order
    const placeOrderBtn = document.getElementById('place-order-btn');
    if (placeOrderBtn) placeOrderBtn.addEventListener('click', placeOrder);

    // Bill modal close
    const closeBillBtn = document.querySelector('.close-bill');
    if (closeBillBtn) {
        closeBillBtn.onclick = () => {
            const modal = document.getElementById('bill-modal');
            if (modal) modal.style.display = 'none';
            window.location.href = 'dashboard.html';
        };
    }
});

// ==========================================
// 2. AUTHENTICATION
// ==========================================
function checkAuthStateAndNav() {
    firebase.auth().onAuthStateChanged(async (user) => {
        const bodyId = document.body.id;
        if (bodyId === 'admin-page' || bodyId === 'seller-dashboard-page' || bodyId === 'admin-sales-page') return;

        const userDetails = user ? await getUserDetails(user.uid) : null;
        updateUserNav(user, userDetails);
    });
}

async function handleRegister(event, role) {
    event.preventDefault();
    const email = event.target.querySelector('[type=email]').value;
    const password = event.target.querySelector('[type=password]').value;

    if (!email || !password) {
        alert("Fill all fields.");
        return;
    }

    let name = null;
    if (role === 'customer') {
        const nameInput = event.target.querySelector('[name=fullname]');
        name = nameInput ? nameInput.value : null;
        if (!name) {
            alert("Enter name.");
            return;
        }
    }

    try {
        const cred = await firebase.auth().createUserWithEmailAndPassword(email, password);
        await db.collection("users").doc(cred.user.uid).set({
            uid: cred.user.uid,
            email: email,
            role: role,
            name: name
        });
        alert('Success! Please log in.');
        window.location.href = role === 'customer' ? 'login.html' : 'login-seller.html';
    } catch (e) {
        alert("Error: " + e.message);
    }
}

async function handleLogin(event) {
    event.preventDefault();
    const formId = event.target.id;
    const email = event.target.querySelector('input[type=email]').value;
    const password = event.target.querySelector('input[type=password]').value;

    if (!email || !password) {
        alert("Enter email and password.");
        return;
    }

    try {
        const cred = await firebase.auth().signInWithEmailAndPassword(email, password);
        const details = await getUserDetails(cred.user.uid);

        if (!details) {
            await firebase.auth().signOut();
            alert('Role not found. Contact admin.');
            return;
        }

        // Enforce correct portal
        if (details.role === 'customer' && formId !== 'login-customer-form') {
            await firebase.auth().signOut();
            alert('Use the Customer Login page.');
            return;
        }
        if (details.role === 'seller' && formId !== 'login-seller-form') {
            await firebase.auth().signOut();
            alert('Use the Seller Login page.');
            return;
        }
        if (details.role === 'admin' && formId !== 'login-customer-form') {
            await firebase.auth().signOut();
            alert('Admin must use main login page.');
            return;
        }

        alert('Login successful!');

        if (details.role === 'customer') window.location.href = 'dashboard.html';
        else if (details.role === 'seller') window.location.href = 'seller-dashboard.html';
        else if (details.role === 'admin') window.location.href = 'admin_dashboard.html';
        else window.location.href = 'index.html';

    } catch (e) {
        alert("Login failed: " + e.message);
    }
}

function handleLogout() {
    firebase.auth().signOut().then(() => {
        localStorage.removeItem('vyapaarCart');
        window.location.href = 'index.html';
    });
}

async function getUserDetails(uid) {
    if (!uid) return null;
    try {
        const doc = await db.collection("users").doc(uid).get();
        return doc.exists ? doc.data() : null;
    } catch (e) {
        console.error(e);
        return null;
    }
}

function updateUserNav(user, details) {
    const containers = document.querySelectorAll('.user-actions, .header-nav');
    const catNav = document.querySelector('.category-nav');

    containers.forEach(c => {
        if (user && details) {
            let html = `<span>Welcome, ${details.name || user.email}</span>`;
            if (details.role === 'customer') {
                html += `
                    <a href="purchase_history.html" class="action-link">History</a>
                    <a href="cart.html" class="action-link">Cart</a>
                `;
                if (catNav) catNav.style.display = 'flex';
            } else if (details.role === 'seller') {
                html += `<a href="seller-dashboard.html" class="action-link">Dashboard</a>`;
                if (catNav) catNav.style.display = 'none';
            } else if (details.role === 'admin') {
                html += `<a href="admin_dashboard.html" class="action-link" style="color:red;">Admin</a>`;
                if (catNav) catNav.style.display = 'none';
            }
            html += `<a href="#" onclick="handleLogout()" class="action-link">Logout</a>`;
            c.innerHTML = html;
        } else {
            c.innerHTML = `
                <a href="login.html" class="action-link">Login</a>
                <a href="register.html" class="action-link">Register</a>
                <a href="cart.html" class="action-link">Cart</a>
            `;
            if (catNav) catNav.style.display = 'flex';
        }
    });
}

// ==========================================
// 3. DASHBOARDS (Customer & Seller)
// ==========================================
function initializeDashboard() {
    firebase.auth().onAuthStateChanged(async (u) => {
        if (!u) {
            window.location.href = 'login.html';
            return;
        }
        const d = await getUserDetails(u.uid);
        if (!d || d.role !== 'customer') {
            window.location.href = 'login.html';
            return;
        }
        const el = document.getElementById('dashboard-username');
        if (el) el.textContent = d.name || u.email;
        displayCustomerProducts();
    });
}

function initializeSellerDashboard() {
    firebase.auth().onAuthStateChanged(async (u) => {
        if (!u) {
            window.location.href = 'login-seller.html';
            return;
        }
        const d = await getUserDetails(u.uid);
        if (!d || d.role !== 'seller') {
            handleLogout();
            return;
        }

        const emailSpan = document.getElementById('seller-email');
        if (emailSpan) emailSpan.textContent = u.email;

        displaySellerProducts();
        setupModal();
        displaySellerChart();
    });
}

// ==========================================
// 4. ADMIN FUNCTIONS
// ==========================================
async function checkAdminAuth() {
    firebase.auth().onAuthStateChanged(async (u) => {
        if (!u) {
            window.location.href = 'index.html';
            return;
        }
        const d = await getUserDetails(u.uid);
        if (!d || d.role !== 'admin') {
            window.location.href = 'index.html';
            return;
        }
    });
}

async function loadAdminDashboardStats() {
    try {
        const [u, p, o] = await Promise.all([
            db.collection('users').get(),
            db.collection('products').get(),
            db.collection('purchases').get()
        ]);
        const uEl = document.getElementById('total-users');
        const pEl = document.getElementById('total-products');
        const oEl = document.getElementById('total-orders');
        if (uEl) uEl.textContent = u.size;
        if (pEl) pEl.textContent = p.size;
        if (oEl) oEl.textContent = o.size;
    } catch (e) {
        console.error(e);
    }
}

async function loadAdminUsersTable(role = null) {
    const tbody = document.querySelector('#users-table tbody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="4">Loading...</td></tr>`;
    try {
        let q = db.collection('users');
        if (role) q = q.where('role', '==', role);
        const snap = await q.orderBy('email').get();
        if (snap.empty) {
            tbody.innerHTML = `<tr><td colspan="4">No users.</td></tr>`;
            return;
        }
        let html = '';
        snap.forEach(doc => {
            const u = doc.data();
            html += `<tr>
                <td>${u.email}</td>
                <td>${u.name || '-'}</td>
                <td>${u.role}</td>
                <td>${u.uid}</td>
            </tr>`;
        });
        tbody.innerHTML = html;
    } catch (e) {
        console.error(e);
        tbody.innerHTML = '<tr><td colspan="4">Error.</td></tr>';
    }
}

// Admin sales analytics – BAR chart + tables
async function loadAdminSellerSales() {
    const totalsBody = document.querySelector('#sales-report-table tbody');
    const byDateBody = document.querySelector('#sales-by-date-table tbody');
    const chartCanvas = document.getElementById('adminSalesChart');

    if (!totalsBody) return;

    totalsBody.innerHTML = `<tr><td colspan="3">Loading data…</td></tr>`;
    if (byDateBody) byDateBody.innerHTML = `<tr><td colspan="4">Loading data…</td></tr>`;

    try {
        const snap = await db.collection('purchases').get();

        const statsBySeller = {};
        const dailyBySeller = {};
        const totalByDate = {};

        snap.forEach(doc => {
            const order = doc.data();
            if (!Array.isArray(order.items)) return;

            const ts = order.timestamp ? new Date(order.timestamp.seconds * 1000) : null;
            const dayKey = ts ? ts.toISOString().slice(0, 10) : 'Unknown';

            order.items.forEach(item => {
                const qty = item.quantity || 1;
                const price = item.price || 0;
                let email = item.seller_email || item.sellerEmail;
                if (!email) email = 'Unknown Seller';

                const revenue = price * qty;

                if (!statsBySeller[email]) statsBySeller[email] = { items: 0, revenue: 0 };
                statsBySeller[email].items += qty;
                statsBySeller[email].revenue += revenue;

                if (!dailyBySeller[email]) dailyBySeller[email] = {};
                if (!dailyBySeller[email][dayKey]) dailyBySeller[email][dayKey] = { items: 0, revenue: 0 };
                dailyBySeller[email][dayKey].items += qty;
                dailyBySeller[email][dayKey].revenue += revenue;

                if (!totalByDate[dayKey]) totalByDate[dayKey] = 0;
                totalByDate[dayKey] += revenue;
            });
        });

        // (1) Totals per seller
        if (Object.keys(statsBySeller).length === 0) {
            totalsBody.innerHTML = '<tr><td colspan="3">No sales found.</td></tr>';
        } else {
            const sellers = Object.entries(statsBySeller)
                .sort((a, b) => b[1].revenue - a[1].revenue);
            let html = '';
            sellers.forEach(([email, data]) => {
                html += `<tr>
                    <td>${email}</td>
                    <td>${data.items}</td>
                    <td>₹${data.revenue.toFixed(2)}</td>
                </tr>`;
            });
            totalsBody.innerHTML = html;
        }

        // (2) Seller by date table
        if (byDateBody) {
            const rows = [];
            Object.entries(dailyBySeller).forEach(([email, dates]) => {
                Object.entries(dates).forEach(([date, data]) => {
                    rows.push({ date, email, items: data.items, revenue: data.revenue });
                });
            });

            if (rows.length === 0) {
                byDateBody.innerHTML = '<tr><td colspan="4">No dated sales data.</td></tr>';
            } else {
                rows.sort((a, b) => {
                    if (a.date === b.date) return b.revenue - a.revenue;
                    return a.date < b.date ? 1 : -1;
                });
                let html = '';
                rows.forEach(r => {
                    html += `<tr>
                        <td>${r.date}</td>
                        <td>${r.email}</td>
                        <td>${r.items}</td>
                        <td>₹${r.revenue.toFixed(2)}</td>
                    </tr>`;
                });
                byDateBody.innerHTML = html;
            }
        }

        // (3) Revenue timeline BAR chart
        if (chartCanvas && typeof Chart !== 'undefined') {
            const labels = Object.keys(totalByDate).sort();
            const data = labels.map(d => totalByDate[d]);

            new Chart(chartCanvas.getContext('2d'), {
                type: 'bar',
                data: {
                    labels,
                    datasets: [{
                        label: 'Total Revenue (₹)',
                        data,
                        backgroundColor: 'rgba(2, 72, 252, 0.8)',
                        borderColor: 'rgba(0, 0, 0, 1)',
                        borderWidth: 1
                    }]
                },
                options: {
                    scales: {
                        x: {
                            ticks: { autoSkip: true, maxTicksLimit: 10 }
                        },
                        y: {
                            beginAtZero: true
                        }
                    },
                    plugins: {
                        legend: { display: true }
                    }
                }
            });
        }
    } catch (e) {
        console.error(e);
        totalsBody.innerHTML = '<tr><td colspan="3">Error loading report.</td></tr>';
        if (byDateBody) byDateBody.innerHTML = '<tr><td colspan="4">Error loading dated report.</td></tr>';
    }
}

// All products grouped by seller
async function buildSellerProductAccordion() {
    const container = document.getElementById('seller-product-accordion');
    if (!container) return;

    container.innerHTML = '<p class="loading-text">Loading sellers and products...</p>';

    try {
        const [sellersSnap, productsSnap] = await Promise.all([
            db.collection('users').where('role', '==', 'seller').get(),
            db.collection('products').get()
        ]);

        if (sellersSnap.empty) {
            container.innerHTML = '<p>No sellers found.</p>';
            return;
        }

        const productsByEmail = {};
        productsSnap.forEach(doc => {
            const p = doc.data();
            const email = p.seller_email || 'Unknown';
            if (!productsByEmail[email]) productsByEmail[email] = [];
            productsByEmail[email].push(p);
        });

        container.innerHTML = '';

        sellersSnap.forEach(doc => {
            const s = doc.data();
            const email = s.email || 'Unknown';
            const items = productsByEmail[email] || [];

            const div = document.createElement('div');
            div.className = 'accordion-item';

            const productsHtml = items.length === 0
                ? '<p>No products</p>'
                : `<ul class="product-list">` +
                    items.map(i =>
                        `<li class="product-list-item">
                            <img src="${i.image}" style="width:40px;height:40px;object-fit:cover;border-radius:4px;margin-right:8px;">
                            <span>${i.name}</span>
                        </li>`
                    ).join('') +
                  `</ul>`;

            div.innerHTML = `
                <button class="accordion-button">
                    <i class="fas fa-store"></i> ${email} (${items.length})
                    <i class="fas fa-chevron-down"></i>
                </button>
                <div class="accordion-panel">
                    ${productsHtml}
                </div>
            `;

            const btn = div.querySelector('.accordion-button');
            btn.onclick = function () {
                const panel = this.nextElementSibling;
                const icon = this.querySelector('.fa-chevron-down, .fa-chevron-up');
                panel.classList.toggle('active');
                if (icon) {
                    icon.classList.toggle('fa-chevron-up');
                    icon.classList.toggle('fa-chevron-down');
                }
            };

            container.appendChild(div);
        });
    } catch (e) {
        console.error(e);
        container.innerHTML = '<p style="color:red">Error loading sellers/products.</p>';
    }
}

async function loadAdminOrdersTable() {
    const tbody = document.querySelector('#orders-table tbody');
    if (!tbody) return;
    try {
        const snap = await db.collection('purchases')
            .orderBy('timestamp', 'desc')
            .limit(20)
            .get();

        if (snap.empty) {
            tbody.innerHTML = `<tr><td colspan="6">No orders.</td></tr>`;
            return;
        }

        let html = '';
        snap.forEach(doc => {
            const o = doc.data();
            const date = o.timestamp
                ? new Date(o.timestamp.seconds * 1000).toLocaleString()
                : '-';
            const name = o.shipping?.name || 'N/A';
            const items = (o.items || [])
                .map(i => `<div>${i.name} x${i.quantity}</div>`)
                .join('');
            html += `<tr>
                <td>${doc.id.substr(0, 8)}...</td>
                <td>${name}</td>
                <td>${o.customerEmail || '-'}</td>
                <td>${items}</td>
                <td>₹${o.totalAmount}</td>
                <td>${date}</td>
            </tr>`;
        });
        tbody.innerHTML = html;
    } catch (e) {
        console.error(e);
        tbody.innerHTML = `<tr><td colspan="6">Error loading orders.</td></tr>`;
    }
}

// ==========================================
// 5. PRODUCTS & RECOMMENDATIONS
// ==========================================
async function displayCustomerProducts() {
    const grid = document.getElementById('customer-product-grid');
    if (!grid) return;
    grid.innerHTML = '<p>Loading...</p>';
    try {
        const snap = await db.collection("products").get();
        if (snap.empty) {
            grid.innerHTML = '<p>No products available.</p>';
            return;
        }
        const products = [];
        snap.forEach(doc => {
            const p = doc.data();
            if (p.stock > 0) products.push({ id: doc.id, ...p });
        });
        if (products.length === 0) {
            grid.innerHTML = '<p>No products available.</p>';
            return;
        }

        products.sort((a, b) => {
            const ta = a.createdAt?.seconds || 0;
            const tb = b.createdAt?.seconds || 0;
            return tb - ta;
        });

        let html = '';
        products.slice(0, 20).forEach(p => {
            html += `
                <div class="product-card">
                    <a href="product-detail.html?id=${p.id}">
                        <img src="${p.image}">
                        <h4>${p.name}</h4>
                        <p>₹${p.price}</p>
                    </a>
                    <button onclick="addToCart('${p.id}','${p.name}',${p.price},'${p.image}','${p.seller_email || ''}')">
                        Add to Cart
                    </button>
                </div>`;
        });
        grid.innerHTML = html;
    } catch (e) {
        console.error(e);
        grid.innerHTML = '<p>Error loading products.</p>';
    }
}

async function initializeProductDetailPageWithRecs() {
    const id = new URLSearchParams(window.location.search).get('id');
    const container = document.getElementById('product-detail-container');
    if (!id || !container) return;

    try {
        const doc = await db.collection("products").doc(id).get();
        if (doc.exists) {
            const p = doc.data();
            container.innerHTML = `
                <div class="product-card" style="box-shadow:none; border:none;">
                    <img src="${p.image}" style="max-height:400px; object-fit:contain; display:block; margin:0 auto 20px;">
                    <h2>${p.name}</h2>
                    <p style="color:#555;">${p.description || ''}</p>
                    <h3 style="color:#28a745;">₹${p.price}</h3>
                    <button
                        onclick="addToCart('${doc.id}','${p.name}',${p.price},'${p.image}','${p.seller_email || ''}')"
                        class="btn-main"
                        style="background:#e63946; color:white; border:none; padding:10px 20px; cursor:pointer;">
                        Add to Cart
                    </button>
                </div>`;

            getRecommendationsBasedOnPurchase(id);
            getRelatedProducts(id, p.category, p.name);
        } else {
            container.innerHTML = '<p>Product not found.</p>';
        }
    } catch (e) {
        console.error(e);
        container.innerHTML = '<p>Error loading product.</p>';
    }
}

async function getRecommendationsBasedOnPurchase(id) {
    const grid = document.getElementById('recommendations-grid');
    if (!grid) return;

    try {
        const snap = await db.collection("purchases").limit(100).get();
        const counts = {};
        let found = false;

        snap.forEach(doc => {
            const o = doc.data();
            if (!Array.isArray(o.items)) return;
            if (o.items.some(i => i.id === id)) {
                found = true;
                o.items.forEach(i => {
                    if (i.id !== id) {
                        counts[i.id] = (counts[i.id] || 0) + 1;
                    }
                });
            }
        });

        if (!found || Object.keys(counts).length === 0) {
            grid.innerHTML = '<p>Be the first to buy this!</p>';
            return;
        }

        const sorted = Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3);

        grid.innerHTML = '';
        for (const [pid] of sorted) {
            const d = await db.collection('products').doc(pid).get();
            if (!d.exists) continue;
            const p = d.data();
            grid.innerHTML += `
                <div class="product-card">
                    <a href="product-detail.html?id=${d.id}">
                        <img src="${p.image}">
                        <h4>${p.name}</h4>
                        <p>₹${p.price}</p>
                    </a>
                </div>`;
        }
    } catch (e) {
        console.error(e);
        grid.innerHTML = '<p>Loading...</p>';
    }
}

async function getRelatedProducts(id, cat, name) {
    const grid = document.getElementById('related-products-grid');
    if (!grid || !cat) return;
    grid.innerHTML = '<p>Loading...</p>';
    try {
        const snap = await db.collection("products")
            .where("category", "==", cat)
            .limit(20)
            .get();

        if (snap.empty) {
            grid.innerHTML = '<p>No related products.</p>';
            return;
        }

        const items = [];
        snap.forEach(doc => {
            if (doc.id === id) return;
            items.push({ id: doc.id, ...doc.data() });
        });

        if (items.length === 0) {
            grid.innerHTML = '<p>No related products.</p>';
            return;
        }

        if (name) {
            const keywords = name.toLowerCase().split(' ').filter(w => w.length > 3);
            items.sort((a, b) => {
                let sa = 0, sb = 0;
                const na = a.name.toLowerCase();
                const nb = b.name.toLowerCase();
                keywords.forEach(k => {
                    if (na.includes(k)) sa += 10;
                    if (nb.includes(k)) sb += 10;
                });
                return sb - sa;
            });
        }

        let html = '';
        items.slice(0, 4).forEach(p => {
            html += `
                <div class="product-card">
                    <a href="product-detail.html?id=${p.id}">
                        <img src="${p.image}">
                        <h4>${p.name}</h4>
                        <p>₹${p.price}</p>
                    </a>
                </div>`;
        });
        grid.innerHTML = html;
    } catch (e) {
        console.error(e);
        grid.innerHTML = '<p>Error loading related products.</p>';
    }
}

// ==========================================
// 6. CART & SEARCH
// ==========================================
function addToCart(id, name, price, img, sellerEmail) {
    if (!sellerEmail || sellerEmail === 'undefined') sellerEmail = null;

    let c = JSON.parse(localStorage.getItem('vyapaarCart')) || [];
    const ex = c.find(i => i.id === id);
    if (ex) ex.quantity++;
    else c.push({ id, name, price, image: img, quantity: 1, seller_email: sellerEmail });

    localStorage.setItem('vyapaarCart', JSON.stringify(c));
    alert("Added!");
    updateCartIconCount(c);
}

function removeFromCart(id) {
    let c = JSON.parse(localStorage.getItem('vyapaarCart')) || [];
    c = c.filter(i => i.id !== id);
    localStorage.setItem('vyapaarCart', JSON.stringify(c));
    if (document.body.id === 'cart-page') displayCartItems();
    updateCartIconCount(c);
}

function displayCartItems() {
    const con = document.querySelector('.cart-layout');
    const c = JSON.parse(localStorage.getItem('vyapaarCart')) || [];
    if (!con) return;
    if (c.length === 0) {
        con.innerHTML = '<p>Empty.</p>';
        return;
    }
    let h = '<div class="cart-list">';
    let tot = 0;
    c.forEach(i => {
        const t = i.price * i.quantity;
        tot += t;
        h += `
            <div class="cart-item">
                <img src="${i.image}">
                <div>
                    <h4>${i.name}</h4>
                    <p>₹${i.price}</p>
                    <button onclick="removeFromCart('${i.id}')">Remove</button>
                </div>
                <div>Qty: ${i.quantity}</div>
                <div>₹${t}</div>
            </div>`;
    });
    h += `
        </div>
        <div class="cart-summary">
            <h3>Total: ₹${tot}</h3>
            <button onclick="window.location.href='payment.html'">Checkout</button>
        </div>`;
    con.innerHTML = h;
}

function updateCartIconCount(c) {
    const el = document.getElementById('cart-count');
    if (el) {
        const n = c.reduce((a, b) => a + b.quantity, 0);
        el.textContent = n;
        el.style.display = n > 0 ? 'block' : 'none';
    }
}

function initializeSearchBar() {
    document.querySelectorAll('.search-bar').forEach(f => {
        f.addEventListener('submit', e => {
            e.preventDefault();
            const q = f.querySelector('input').value.trim();
            if (q) window.location.href = `search.html?q=${encodeURIComponent(q)}`;
        });
    });
}

function initializeSearchPage() {
    const q = new URLSearchParams(window.location.search).get('q');
    const grid = document.getElementById('search-results-grid');
    const title = document.getElementById('search-query-title');
    if (!grid || !title) return;
    title.textContent = q ? `Results: "${q}"` : "No query";
    if (!q) {
        grid.innerHTML = '<p>No search query.</p>';
        return;
    }
    db.collection("products").get().then(snap => {
        const res = [];
        const ql = q.toLowerCase();
        snap.forEach(d => {
            const p = d.data();
            if ((p.name || '').toLowerCase().includes(ql)) {
                res.push({ id: d.id, ...p });
            }
        });
        if (res.length === 0) {
            grid.innerHTML = '<p>No matches.</p>';
            return;
        }
        let h = '';
        res.forEach(p => {
            h += `
                <div class="product-card">
                    <a href="product-detail.html?id=${p.id}">
                        <img src="${p.image}">
                        <h4>${p.name}</h4>
                        <p>₹${p.price}</p>
                    </a>
                </div>`;
        });
        grid.innerHTML = h;
    }).catch(e => {
        console.error(e);
        grid.innerHTML = '<p>Error loading search results.</p>';
    });
}

function initializeCategoryPage() {
    const cat = new URLSearchParams(window.location.search).get('name') || 'All Products';
    const title = document.getElementById('category-title');
    if (title) title.textContent = cat;
    displayCategoryProducts(cat, 'default');
    const sortSel = document.getElementById('sort-products');
    if (sortSel) {
        sortSel.addEventListener('change', e => {
            displayCategoryProducts(cat, e.target.value || 'default');
        });
    }
}

async function displayCategoryProducts(cat, sort) {
    const grid = document.getElementById('category-product-grid');
    if (!grid) return;
    grid.innerHTML = '<p>Loading...</p>';
    try {
        const snap = await db.collection("products").get();
        if (snap.empty) {
            grid.innerHTML = '<p>No products.</p>';
            return;
        }

        let items = [];
        snap.forEach(doc => {
            const p = doc.data();
            if (p.stock > 0 && (cat === 'All Products' || p.category === cat)) {
                items.push({ id: doc.id, ...p });
            }
        });

        if (items.length === 0) {
            grid.innerHTML = '<p>No products.</p>';
            return;
        }

        if (sort === 'price-asc') {
            items.sort((a, b) => (a.price || 0) - (b.price || 0));
        } else if (sort === 'price-desc') {
            items.sort((a, b) => (b.price || 0) - (a.price || 0));
        } else {
            items.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        }

        let html = '';
        items.slice(0, 50).forEach(p => {
            html += `
                <div class="product-card">
                    <a href="product-detail.html?id=${p.id}">
                        <img src="${p.image}">
                        <h4>${p.name}</h4>
                        <p>₹${p.price}</p>
                    </a>
                    <button onclick="addToCart('${p.id}','${p.name}',${p.price},'${p.image}','${p.seller_email || ''}')">
                        Add to Cart
                    </button>
                </div>`;
        });
        grid.innerHTML = html;
    } catch (e) {
        console.error(e);
        grid.innerHTML = '<p>Error loading products.</p>';
    }
}

// ==========================================
// 7. SELLER LOGIC
// ==========================================
async function displaySellerProducts() {
    const user = firebase.auth().currentUser;
    const tbody = document.getElementById('seller-product-list-body');
    if (!user || !tbody) return;
    try {
        const snap = await db.collection("products")
            .where("seller_uid", "==", user.uid)
            .orderBy("createdAt", "desc")
            .get();
        let h = '';
        snap.forEach(doc => {
            const p = doc.data();
            h += `
                <tr>
                    <td><img src="${p.image}" class="product-list-img"></td>
                    <td>${p.name}</td>
                    <td>₹${p.price}</td>
                    <td>${p.stock}</td>
                    <td>${p.category}</td>
                    <td>
                        <button onclick="deleteProduct('${doc.id}','${p.image}')" class="btn-delete">Delete</button>
                    </td>
                </tr>`;
        });
        tbody.innerHTML = h || '<tr><td colspan="6">No products.</td></tr>';
    } catch (e) {
        console.error(e);
        tbody.innerHTML = '<tr><td colspan="6">Error loading products.</td></tr>';
    }
}

async function handleProductUpload(e) {
    e.preventDefault();
    const user = firebase.auth().currentUser;
    if (!user) return;

    const f = e.target;
    const btn = f.querySelector('button');

    const name = f.querySelector('#product-name').value;
    const price = parseFloat(f.querySelector('#product-price').value);
    const stock = parseInt(f.querySelector('#product-stock').value);
    const cat = f.querySelector('#product-category').value;
    const desc = f.querySelector('#product-description').value;
    const file = f.querySelector('#product-image').files[0];

    if (!file || !name || isNaN(price) || isNaN(stock) || !cat) {
        alert("Fill all required fields and select an image.");
        return;
    }

    btn.disabled = true;
    btn.textContent = "Uploading...";

    try {
        const ref = storage.ref(`product_images/${user.uid}/${Date.now()}_${file.name}`);
        await ref.put(file);
        const url = await ref.getDownloadURL();

        await db.collection("products").add({
            name,
            price,
            stock,
            category: cat,
            description: desc,
            image: url,
            seller_uid: user.uid,
            seller_email: user.email,
            sales: 0,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        alert("Added!");
        f.reset();
        closeModal();
        displaySellerProducts();
        displaySellerChart();
    } catch (e) {
        alert(e.message);
    } finally {
        btn.disabled = false;
        btn.textContent = "Add Product";
    }
}

async function deleteProduct(id, url) {
    if (!confirm("Delete?")) return;
    try {
        await db.collection("products").doc(id).delete();
        if (url) await storage.refFromURL(url).delete();
        alert("Deleted.");
        displaySellerProducts();
        displaySellerChart();
    } catch (e) {
        alert(e.message);
    }
}

async function displaySellerChart() {
    const cvs = document.getElementById('myProductChart');
    const user = firebase.auth().currentUser;
    if (!cvs || !user || typeof Chart === 'undefined') return;

    try {
        const snap = await db.collection("products")
            .where("seller_uid", "==", user.uid)
            .get();
        if (snap.empty) {
            cvs.style.display = 'none';
            return;
        }

        const labels = [];
        const sold = [];
        const stock = [];

        snap.forEach(d => {
            const p = d.data();
            labels.push(p.name);
            sold.push(p.sales || 0);
            stock.push(p.stock || 0);
        });

        new Chart(cvs.getContext('2d'), {
            type: 'bar',
            data: {
                labels,
                datasets: [
                    { label: 'Sold', data: sold },
                    { label: 'Stock', data: stock }
                ]
            }
        });
    } catch (e) {
        console.error(e);
    }
}

function setupModal() {
    const m = document.getElementById('add-product-modal');
    const btn = document.getElementById('add-product-btn');
    const cls = document.querySelector('.close-modal');
    if (!m || !btn || !cls) return;

    btn.onclick = () => m.style.display = 'block';
    cls.onclick = () => m.style.display = 'none';
    window.onclick = (e) => { if (e.target === m) m.style.display = 'none'; };
}

function closeModal() {
    const m = document.getElementById('add-product-modal');
    if (m) m.style.display = 'none';
}

// ==========================================
// 8. ORDER HISTORY & PAYMENT
// ==========================================
function initializePurchaseHistory() {
    firebase.auth().onAuthStateChanged(async u => {
        if (!u) {
            window.location.href = 'login.html';
            return;
        }
        const con = document.getElementById('order-history-container');
        if (!con) return;

        try {
            const snap = await db.collection("purchases")
                .where("customerId", "==", u.uid)
                .orderBy("timestamp", "desc")
                .get();

            if (snap.empty) {
                con.innerHTML = '<p>No orders yet.</p>';
                return;
            }

            let h = '';
            snap.forEach(doc => {
                const o = doc.data();
                const itemsHtml = (o.items || [])
                    .map(i => `<div>${i.name} x${i.quantity}</div>`)
                    .join('');
                const dateStr = o.timestamp
                    ? new Date(o.timestamp.seconds * 1000).toLocaleString()
                    : '-';

                h += `
                    <div class="order-card">
                        <div class="order-header">
                            <h4>Order ${doc.id.substr(0, 8)}...</h4>
                            <span>₹${o.totalAmount}</span>
                        </div>
                        <p>${dateStr} | ${o.status || 'Pending'}</p>
                        <div class="order-items">
                            ${itemsHtml}
                        </div>
                        <button class="btn-main"
                                style="margin-top:8px;"
                                onclick="downloadInvoiceFromHistory('${doc.id}')">
                            Download Invoice
                        </button>
                    </div>`;
            });
            con.innerHTML = h;
        } catch (e) {
            console.error(e);
            con.innerHTML = '<p>Error loading history.</p>';
        }
    });
}
async function downloadInvoiceFromHistory(orderId) {
    try {
        const snap = await db.collection('purchases').doc(orderId).get();
        if (!snap.exists) { alert('Order not found'); return; }
        const data = snap.data();
        generateInvoicePdf(orderId, data);
    } catch (e) {
        console.error(e);
        alert('Could not download invoice.');
    }
}


function formatInvoiceDate(ts) {
    if (!ts) return new Date().toLocaleString();
    if (ts.seconds !== undefined) return new Date(ts.seconds * 1000).toLocaleString();
    if (typeof ts === 'string') {
        const d = new Date(ts);
        if (!isNaN(d)) return d.toLocaleString();
    }
    if (ts instanceof Date) return ts.toLocaleString();
    return new Date().toLocaleString();
}

function generateInvoicePdf(orderId, order) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
        alert('PDF library not loaded.');
        return;
    }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });

    const marginLeft = 40;
    let y = 40;
    doc.setFontSize(16);
    doc.text('Vyapaar - Order Invoice', marginLeft, y);
    y += 22;

    doc.setFontSize(11);
    doc.text(`Order ID: ${orderId}`, marginLeft, y); y += 16;
    doc.text(`Date: ${formatInvoiceDate(order.timestamp || order.createdAt || order.date)}`, marginLeft, y); y += 18;
    if (order.customerEmail) {
        doc.text(`Customer Email: ${order.customerEmail}`, marginLeft, y);
        y += 14;
    }

    const s = order.shipping || {};
    if (s.name || s.address || s.city || s.pincode) {
        let addr = [];
        if (s.name) addr.push(s.name);
        if (s.address) addr.push(s.address);
        if (s.city) addr.push(s.city);
        if (s.pincode) addr.push(s.pincode);
        doc.text('Shipping To: ' + addr.join(', '), marginLeft, y);
        y += 18;
    }

    // Items header
    y += 4;
    doc.setDrawColor(200);
    doc.setLineWidth(0.5);
    doc.line(marginLeft, y, 555, y);
    y += 10;

    doc.setFontSize(11);
    const colX = { name: marginLeft, qty: 320, price: 390, total: 470 };
    doc.text('Item', colX.name, y);
    doc.text('Qty', colX.qty, y);
    doc.text('Price', colX.price, y, { align: 'right' });
    doc.text('Total', colX.total, y, { align: 'right' });
    y += 8;
    doc.line(marginLeft, y, 555, y);
    y += 12;
    doc.setFontSize(10);

    const items = order.items || [];
    if (items.length === 0) {
        doc.text('No items', marginLeft, y);
        y += 14;
    } else {
        for (let it of items) {
            if (y > 750) { doc.addPage(); y = 40; }
            const name = String(it.name || '');
            const qty = String(it.quantity || 1);
            const price = it.price == null ? '' : String(it.price);
            const lineTotal = it.price == null ? '' : String((it.price || 0) * (it.quantity || 1));
            doc.text(name, colX.name, y);
            doc.text(qty, colX.qty, y, { align: 'center' });
            doc.text(price, colX.price, y, { align: 'right' });
            doc.text(lineTotal, colX.total, y, { align: 'right' });
            y += 16;
        }
    }

    y += 8;
    doc.line(marginLeft, y, 555, y);
    y += 12;

    const subtotal = order.subtotal != null ? Number(order.subtotal) : Number(order.totalAmount || 0);
    const shippingFee = Number(order.shippingFee || 0);
    const total = Number(order.totalAmount != null ? order.totalAmount : (subtotal + shippingFee));

    doc.text(`Subtotal: ${String(subtotal)}`, colX.total, y, { align: 'right' });
    y += 14;
    doc.text(`Shipping: ${String(shippingFee)}`, colX.total, y, { align: 'right' });
    y += 18;
    doc.setFontSize(12);
    doc.text(`Total: ${String(total)}`, colX.total, y, { align: 'right' });

    y += 30;
    doc.setFontSize(9);
    doc.text('Thank you for shopping with Vyapaar!', marginLeft, y);

    doc.save(`invoice_${orderId}.pdf`);
}
// === populateBillModal ===
// Fills the bill modal UI elements. Add this to script.js.
// === Populate bill modal and wire modal controls ===
function populateBillModal(orderId, order) {
    const idEl = document.getElementById('bill-order-id');
    const dateEl = document.getElementById('bill-date');
    const shipEl = document.getElementById('bill-shipping-to');
    const payEl = document.getElementById('bill-payment-method');
    const itemsTbody = document.getElementById('bill-items-body');
    const subtotalEl = document.getElementById('bill-subtotal');
    const shippingEl = document.getElementById('bill-shipping');
    const totalEl = document.getElementById('bill-grand-total');

    if (idEl) idEl.textContent = orderId || '-';
    if (dateEl) dateEl.textContent = formatInvoiceDate(order.timestamp || order.createdAt || order.date || order.timestampString || new Date().toISOString());

    // Shipping
    const s = order.shipping || {};
    const shipParts = [];
    if (s.name) shipParts.push(s.name);
    if (s.address) shipParts.push(s.address);
    if (s.city) shipParts.push(s.city);
    if (s.pincode) shipParts.push(s.pincode);
    if (shipEl) shipEl.textContent = shipParts.join(', ') || '-';

    // Payment method
    if (payEl) payEl.textContent = (s.paymentMethod || order.paymentMethod || '-') ;

    // Items table
    if (itemsTbody) {
        const items = order.items || [];
        if (items.length === 0) {
            itemsTbody.innerHTML = '<tr><td colspan="4">No items.</td></tr>';
        } else {
            itemsTbody.innerHTML = items.map(it => {
                const qty = it.quantity || 1;
                const price = it.price == null ? '' : String(it.price);
                const line = it.price == null ? '' : String((it.price || 0) * qty);
                // escape name
                const name = (it.name || '').replace(/</g,'&lt;').replace(/>/g,'&gt;');
                return `<tr>
                    <td style="padding:8px 6px;">${name}</td>
                    <td style="text-align:center">${qty}</td>
                    <td style="text-align:right">${price}</td>
                    <td style="text-align:right">${line}</td>
                </tr>`;
            }).join('');
        }
    }

    if (subtotalEl) subtotalEl.textContent = String(order.subtotal != null ? order.subtotal : (order.totalAmount != null ? order.totalAmount : 0));
    if (shippingEl) shippingEl.textContent = String(order.shippingFee != null ? order.shippingFee : 0);
    if (totalEl) totalEl.textContent = String(order.totalAmount != null ? order.totalAmount : (order.subtotal != null ? order.subtotal : 0));

    // Ensure the Download button will generate the same invoice
    const dlBtn = document.getElementById('download-invoice-btn');
    if (dlBtn) {
        dlBtn.onclick = () => {
            // if order object contains Firestore timestamp, keep it; if not, attach a string timestamp
            const pdfOrder = Object.assign({}, order);
            if (!pdfOrder.timestamp && pdfOrder.timestampString) {
                pdfOrder.timestamp = pdfOrder.timestampString;
            }
            generateInvoicePdf(orderId, pdfOrder);
        };
    }
}

// Hook modal close button if not already hooked
(function wireBillModalClose() {
    const close = document.querySelector('.close-bill');
    const modal = document.getElementById('bill-modal');
    if (close && modal && !close._wired) {
        close.addEventListener('click', () => { modal.style.display = 'none'; });
        close._wired = true;
    }
    // also close when clicking outside content
    window.addEventListener('click', (e) => {
        if (!modal) return;
        if (e.target === modal) modal.style.display = 'none';
    });
})();

// Optional quick debug helper you can run in the browser console:
// 1) Check last saved invoice data (set by placeOrder): window._lastOrderInvoice
// 2) If present, populate modal manually: populateBillModal(window._lastOrderInvoice.id, window._lastOrderInvoice.data)

function initializePaymentPage() {
    const c = JSON.parse(localStorage.getItem('vyapaarCart')) || [];
    if (c.length === 0) {
        window.location.href = 'dashboard.html';
        return;
    }
    const sub = c.reduce((a, b) => a + (b.price * b.quantity), 0);
    const ship = sub > 5000 ? 0 : 50;

    const subEl = document.getElementById('subtotal-review');
    const shipEl = document.getElementById('shipping-review');
    const totalEl = document.getElementById('grand-total-review');
    const listEl = document.getElementById('cart-items-review');

    if (subEl) subEl.textContent = `₹${sub}`;
    if (shipEl) shipEl.textContent = `₹${ship}`;
    if (totalEl) totalEl.textContent = `₹${sub + ship}`;
    if (listEl) {
        listEl.innerHTML = c.map(i => `<div>${i.name} x${i.quantity}</div>`).join('');
    }
}

async function placeOrder() {
    const user = firebase.auth().currentUser;
    if (!user) {
        alert("Log in first.");
        return;
    }
    const c = JSON.parse(localStorage.getItem('vyapaarCart')) || [];
    if (c.length === 0) return;

    const form = document.getElementById('shipping-form');
    if (!form || !form.checkValidity()) {
        if (form) form.reportValidity();
        return;
    }

    const ship = {
        name: form.querySelector('#fullName').value,
        address: form.querySelector('#address1').value,
        city: form.querySelector('#city').value,
        pincode: form.querySelector('#pincode').value,
        paymentMethod: form.querySelector('#paymentMethod').value
    };

    const sub = c.reduce((a, b) => a + (b.price * b.quantity), 0);
    const fee = sub > 5000 ? 0 : 50;
    const total = sub + fee;

    const btn = document.getElementById('place-order-btn');
    if (btn) {
        btn.disabled = true;
        btn.textContent = "Processing...";
    }

    try {
        const ref = await db.collection("purchases").add({
            customerId: user.uid,
            customerEmail: user.email,
            items: c,
            shipping: ship,
            subtotal: sub,
            shippingFee: fee,
            totalAmount: total,
            status: "Pending",
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });

        // Update stock/sales
        const batch = db.batch();
        c.forEach(i => {
            const docRef = db.collection("products").doc(i.id);
            batch.update(docRef, {
                stock: firebase.firestore.FieldValue.increment(-i.quantity),
                sales: firebase.firestore.FieldValue.increment(i.quantity)
            });
        });
        await batch.commit();

       // After successful db.collection('purchases').add(...) and batch.commit()

// Prepare order object for modal & pdf
const orderDataForModal = {
    customerEmail: user.email,
    items: c,
    shipping: ship,
    subtotal: sub,
    shippingFee: fee,
    totalAmount: total,
    // use ISO string for consistent display
    timestamp: new Date().toISOString()
};

// store in global for quick access if needed
window._lastOrderInvoice = { id: ref.id, data: orderDataForModal };

// populate bill modal UI
populateBillModal(ref.id, orderDataForModal);

// show modal
const modal = document.getElementById('bill-modal');
if (modal) modal.style.display = 'block';

// wire Download button
const dlBtn = document.getElementById('download-invoice-btn');
if (dlBtn) {
    dlBtn.onclick = () => generateInvoicePdf(ref.id, orderDataForModal);
}

        localStorage.removeItem('vyapaarCart');
    } catch (e) {
        console.error(e);
        alert("Order failed.");
        if (btn) {
            btn.disabled = false;
            btn.textContent = "Place Order";
        }
    }
}

// ==========================================
// 9. GLOBAL HOME BUTTON
// ==========================================
function createHomeButton() {
    if (document.getElementById('floating-home-btn')) return;
    const btn = document.createElement('a');
    btn.id = 'floating-home-btn';
    btn.href = 'index.html';
    btn.className = 'floating-home-btn';
    btn.textContent = '🏠';
    document.body.appendChild(btn);
}
