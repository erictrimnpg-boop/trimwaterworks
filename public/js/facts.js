// Binx Facts: a small, dismissible card with a random water/plumbing fact.
(function () {
  var FACTS = [
    "A faucet dripping once per second can waste more than 3,000 gallons of water a year.",
    "Household leaks can waste nearly 10,000 gallons of water a year in the average home.",
    "Leak check: put a few drops of food coloring in your toilet tank. If color shows up in the bowl within about 10 minutes without flushing, the flapper is leaking.",
    "The curve under your sink, the P-trap, holds a little water on purpose. That water seal keeps sewer gas out of your home.",
    "The word “plumber” comes from the Latin plumbum, meaning lead. Roman pipes were often made of lead.",
    "Pool chlorine works best when the water’s pH is kept around 7.2 to 7.8.",
    "Sunlight breaks down pool chlorine fast. Stabilizer (cyanuric acid) helps protect it from UV.",
    "Tank water heaters have a temperature and pressure (T&P) relief valve, a safety valve that opens if temperature or pressure gets too high.",
    "In California, water heaters must be braced or strapped to resist earthquakes.",
    "Sediment settles at the bottom of tank water heaters over time. Flushing the tank helps it heat efficiently.",
    "That loud bang when a valve shuts quickly is “water hammer”, a pressure shock wave in the pipes.",
    "Ball valves open and close with just a quarter turn of the handle.",
    "Water expands as it heats. An expansion tank gives it somewhere to go in a closed system.",
    "Copper has natural antimicrobial properties, one reason it’s been used for water lines for so long.",
    "California limits new showerheads to 1.8 gallons per minute. The federal limit is 2.5.",
    "New toilets sold in California use no more than 1.28 gallons per flush.",
    "The California Plumbing Code is based on the Uniform Plumbing Code (UPC).",
    "A gallon of water weighs about 8.34 pounds.",
    "About 71% of Earth’s surface is covered by water, but less than 3% of Earth’s water is fresh.",
    "Clogged gutters can overflow and send rainwater toward your home’s foundation.",
    "Pressure washers are rated by PSI (pressure) and GPM (water flow). Both matter for cleaning power.",
    "Know where your main water shut-off is. In a burst-pipe emergency, it’s the first thing to turn off.",
    "Sea otters have the densest fur of any animal, up to about a million hairs per square inch. Binx is very proud of this.",
    "Sea otters often hold paws while they float so they don’t drift apart. Binx prefers a pool skimmer.",
    "Ancient Roman aqueducts carried water into cities using nothing but gravity."
  ];
  var KEY = "tw_fact_closed", box, i = Math.floor(Math.random() * FACTS.length), timer;
  function el() {
    if (box) return box;
    box = document.createElement("aside");
    box.className = "binx-fact"; box.setAttribute("role", "status"); box.setAttribute("aria-live", "polite"); box.hidden = true;
    box.innerHTML = '<img src="/img/binx-face.webp" alt="" width="120" height="120"><div class="bf-body"><p class="bf-kicker">Binx Fact</p><p class="bf-text"></p>' +
      '<div class="bf-actions"><button type="button" class="bf-next">Another fact</button></div></div><button type="button" class="bf-x" aria-label="Close Binx fact">×</button>';
    document.body.appendChild(box);
    box.querySelector(".bf-next").addEventListener("click", function () { next(); hold(); });
    box.querySelector(".bf-x").addEventListener("click", function () { hide(); try { sessionStorage.setItem(KEY, "1"); } catch (e) {} });
    box.addEventListener("mouseenter", hold); box.addEventListener("focusin", hold);
    return box;
  }
  function next() { i = (i + 1 + Math.floor(Math.random() * (FACTS.length - 1))) % FACTS.length; el().querySelector(".bf-text").textContent = FACTS[i]; }
  function hold() { clearTimeout(timer); }
  function show(auto) {
    next(); el().hidden = false; requestAnimationFrame(function () { box.classList.add("in"); });
    clearTimeout(timer); if (auto) timer = setTimeout(hide, 16000);
  }
  function hide() { if (!box) return; box.classList.remove("in"); clearTimeout(timer); setTimeout(function () { box.hidden = true; }, 300); }
  window.binxFact = function () { show(false); };
  var closed = false; try { closed = sessionStorage.getItem(KEY) === "1"; } catch (e) {}
  if (!closed && !document.body.classList.contains("page-game")) setTimeout(function () { show(true); }, 14000);
})();
