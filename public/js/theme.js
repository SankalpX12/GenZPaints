(function () {
    const root = document.documentElement;
    let theme = 'light';

    try {
        theme = localStorage.getItem('genzpaints-theme') === 'dark' ? 'dark' : 'light';
    } catch (error) {
        theme = 'light';
    }

    root.dataset.theme = theme;

    document.addEventListener('DOMContentLoaded', function () {
        const navigation = document.querySelector('header nav');

        if (!navigation) {
            return;
        }

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'theme-toggle';
        toggle.setAttribute('role', 'switch');
        toggle.setAttribute('aria-label', 'Dark mode');

        function renderToggle() {
            const isDark = root.dataset.theme === 'dark';
            toggle.setAttribute('aria-checked', String(isDark));
            toggle.textContent = isDark ? '☀ Light' : '☾ Dark';
            toggle.title = isDark ? 'Switch to light mode' : 'Switch to dark mode';
        }

        toggle.addEventListener('click', function () {
            root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';

            try {
                localStorage.setItem('genzpaints-theme', root.dataset.theme);
            } catch (error) {
                theme = root.dataset.theme;
            }

            renderToggle();
        });

        window.addEventListener('storage', function (event) {
            if (event.key === 'genzpaints-theme') {
                root.dataset.theme = event.newValue === 'dark' ? 'dark' : 'light';
                renderToggle();
            }
        });

        renderToggle();
        navigation.appendChild(toggle);
    });
}());