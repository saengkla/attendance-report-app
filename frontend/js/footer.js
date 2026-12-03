document.addEventListener('DOMContentLoaded', () => {
  const linkStyle = "hover:text-blue-600 hover:underline transition-colors duration-200 cursor-pointer";
  const linkUrl = "mailto:varawut-sirin@moph.go.th";
  const linkTitle = "ส่งอีเมลถึง varawut-sirin@moph.go.th";
  const text = "Copyright © 2026 โรงพยาบาลสิรินธร Dev.By Varawut Saengkla";

  // 1. ตรวจสอบว่าหน้านี้มีกล่อง Login หรือไม่
  const loginCard = document.getElementById('login-card');
  
  if (loginCard) {
    // ถ้าเป็นหน้า Login ให้แทรกไว้ในกล่อง (พร้อมเส้นคั่นบางๆ)
    const innerFooter = `
      <div class="text-center mt-6 pt-4 border-t border-slate-100 text-xs text-slate-400 no-print">
        <a href="${linkUrl}" class="${linkStyle}" title="${linkTitle}">
          ${text}
        </a>
      </div>
    `;
    loginCard.insertAdjacentHTML('beforeend', innerFooter);
  } else {
    // ถ้าเป็นหน้าอื่นๆ (Dashboard, Report) ให้แทรกไว้ด้านล่างสุดของ Body
    const pageFooter = `
      <footer class="text-center py-6 mt-8 text-sm text-slate-400 no-print">
        <a href="${linkUrl}" class="${linkStyle}" title="${linkTitle}">
          ${text}
        </a>
      </footer>
    `;
    document.body.insertAdjacentHTML('beforeend', pageFooter);
  }
});