/**
 * Background Particle System — Animated welcome screen
 */
const Particles = (() => {
  let canvas, ctx;
  let particles = [];
  let animId = null;
  let width, height;

  const GEM_COLORS = [
    '#ff4466', '#4488ff', '#44dd88', '#ffcc33',
    '#aa55ff', '#ff8833', '#33ddee'
  ];

  class Particle {
    constructor() {
      this.reset();
    }

    reset() {
      this.x = Math.random() * width;
      this.y = Math.random() * height;
      this.size = Math.random() * 6 + 2;
      this.speedX = (Math.random() - 0.5) * 0.5;
      this.speedY = (Math.random() - 0.5) * 0.5;
      this.color = GEM_COLORS[Math.floor(Math.random() * GEM_COLORS.length)];
      this.alpha = Math.random() * 0.4 + 0.1;
      this.pulse = Math.random() * Math.PI * 2;
      this.pulseSpeed = Math.random() * 0.02 + 0.005;
    }

    update() {
      this.x += this.speedX;
      this.y += this.speedY;
      this.pulse += this.pulseSpeed;
      this.alpha = 0.1 + Math.sin(this.pulse) * 0.15 + 0.15;

      if (this.x < -10 || this.x > width + 10 || this.y < -10 || this.y > height + 10) {
        this.reset();
      }
    }

    draw(ctx) {
      ctx.save();
      ctx.globalAlpha = this.alpha;
      ctx.fillStyle = this.color;
      ctx.shadowColor = this.color;
      ctx.shadowBlur = this.size * 3;
      
      // Draw diamond shape
      ctx.beginPath();
      const s = this.size;
      ctx.moveTo(this.x, this.y - s);
      ctx.lineTo(this.x + s * 0.7, this.y);
      ctx.lineTo(this.x, this.y + s);
      ctx.lineTo(this.x - s * 0.7, this.y);
      ctx.closePath();
      ctx.fill();
      
      ctx.restore();
    }
  }

  function init(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    resize();
    
    particles = [];
    for (let i = 0; i < 50; i++) {
      particles.push(new Particle());
    }
    
    window.addEventListener('resize', resize);
  }

  function resize() {
    width = canvas.width = canvas.parentElement.clientWidth;
    height = canvas.height = canvas.parentElement.clientHeight;
  }

  function start() {
    if (animId) return;

    function loop() {
      ctx.clearRect(0, 0, width, height);

      // Draw connections
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 150) {
            ctx.save();
            ctx.globalAlpha = (1 - dist / 150) * 0.08;
            ctx.strokeStyle = particles[i].color;
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      particles.forEach(p => {
        p.update();
        p.draw(ctx);
      });

      animId = requestAnimationFrame(loop);
    }
    loop();
  }

  function stop() {
    if (animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }
  }

  return { init, start, stop };
})();
