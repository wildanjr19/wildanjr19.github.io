const menuToggle = document.querySelector(".menu-toggle");
const navigation = document.querySelector("#navigation");

function closeMenu() {
  if (!menuToggle || !navigation) return;
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "Buka navigasi");
  navigation.classList.remove("is-open");
}

if (menuToggle && navigation) {
  menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    menuToggle.setAttribute(
      "aria-label",
      isOpen ? "Buka navigasi" : "Tutup navigasi",
    );
    navigation.classList.toggle("is-open", !isOpen);
  });

  navigation
    .querySelectorAll("a")
    .forEach((link) => link.addEventListener("click", closeMenu));

  document.addEventListener("keydown", (event) => {
    if (
      event.key === "Escape" &&
      menuToggle.getAttribute("aria-expanded") === "true"
    ) {
      closeMenu();
      menuToggle.focus();
    }
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".nav-wrap")) closeMenu();
  });

  window.matchMedia("(min-width: 761px)").addEventListener("change", (event) => {
    if (event.matches) closeMenu();
  });
}

const filters = document.querySelectorAll(".filter");
const projects = document.querySelectorAll("[data-category]");
const filterStatus = document.querySelector("#filter-status");
const projectsEmpty = document.querySelector("#projects-empty");

filters.forEach((button) => {
  button.addEventListener("click", () => {
    const category = button.dataset.filter;
    const orderedProjects = [...projects];
    if (category === "ai") {
      orderedProjects.sort(
        (a, b) => (a.dataset.aiOrder ?? 99) - (b.dataset.aiOrder ?? 99),
      );
    }
    orderedProjects.forEach((project) => project.parentElement.append(project));

    filters.forEach((filter) => {
      const selected = filter === button;
      filter.classList.toggle("active", selected);
      filter.setAttribute("aria-pressed", String(selected));
    });

    let visibleCount = 0;
    orderedProjects.forEach((project) => {
      const visible =
        category === "all" ||
        project.dataset.category.split(" ").includes(category);
      project.hidden = !visible;
      if (visible) {
        visibleCount += 1;
        const numberEl = project.querySelector(".project-number");
        if (numberEl) {
          numberEl.textContent = String(visibleCount).padStart(2, "0");
        }
      }
    });

    if (filterStatus) {
      filterStatus.textContent = `Menampilkan ${visibleCount} proyek.`;
    }
    if (projectsEmpty) {
      projectsEmpty.hidden = visibleCount !== 0;
    }
  });
});

const year = document.querySelector("#year");
if (year) year.textContent = new Date().getFullYear();

const activitySection = document.querySelector("#aktivitas");

if (activitySection) {
  const calendarEl = document.querySelector("#activity-calendar");
  const scrollEl = document.querySelector("#activity-scroll");
  const readoutEl = document.querySelector("#activity-readout");
  const subtitleEl = document.querySelector("#activity-subtitle");
  const syncEl = document.querySelector("#activity-sync");
  const metricsEl = document.querySelector("#activity-metrics");
  const githubTotalEl = document.querySelector("#github-total");
  const githubPeriodEl = document.querySelector("#github-period");
  const wakatimeMetricEl = document.querySelector("#metric-wakatime");
  const wakatimeTotalEl = document.querySelector("#wakatime-total");
  const wakatimePeriodEl = document.querySelector("#wakatime-period");
  const wakatimeTodayMetricEl = document.querySelector("#metric-wakatime-today");
  const wakatimeTodayLabelEl = document.querySelector("#wakatime-today-label");
  const wakatimeTodayEl = document.querySelector("#wakatime-today");
  const wakatimeTodayPeriodEl = document.querySelector("#wakatime-today-period");
  const wakatimeAvgMetricEl = document.querySelector("#metric-wakatime-avg");
  const wakatimeAvgEl = document.querySelector("#wakatime-avg");
  const wakatimeAvgPeriodEl = document.querySelector("#wakatime-avg-period");

  const numberFormatter = new Intl.NumberFormat("id-ID");
  const decimalFormatter = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 1,
  });
  const monthShortFormatter = new Intl.DateTimeFormat("id-ID", {
    month: "short",
  });
  const monthYearFormatter = new Intl.DateTimeFormat("id-ID", {
    month: "short",
    year: "numeric",
  });
  const fullDateFormatter = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const shortDateFormatter = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
  });
  const wibIsoDateFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const wibTimeFormatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const wibShortDateFormatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
  });

  function parseIsoDate(isoDate) {
    const [y, m, d] = isoDate.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function formatDuration(totalSeconds) {
    const roundedMinutes = Math.round(Math.max(0, totalSeconds) / 60);
    if (roundedMinutes === 0) return "0 mnt";
    const hours = Math.floor(roundedMinutes / 60);
    const minutes = roundedMinutes % 60;
    if (hours === 0) return `${minutes} mnt`;
    if (minutes === 0) return `${numberFormatter.format(hours)} jam`;
    return `${numberFormatter.format(hours)} jam ${minutes} mnt`;
  }

  function syncMetricLayout() {
    if (!metricsEl) return;
    const visibleCount = metricsEl.querySelectorAll(
      ".activity-metric:not([hidden])",
    ).length;
    metricsEl.dataset.count = String(Math.max(1, visibleCount));
    metricsEl.style.setProperty("--metric-cols", String(Math.max(1, visibleCount)));
  }

  function formatDayReadout(day) {
    const dateLabel = fullDateFormatter.format(parseIsoDate(day.date));
    if (day.count === 0) {
      return `${dateLabel} · Tidak ada kontribusi`;
    }
    return `${dateLabel} · ${numberFormatter.format(day.count)} kontribusi`;
  }

  function renderSyncStamp(generatedAt) {
    if (!syncEl || !generatedAt) return;
    const parsed = new Date(generatedAt);
    if (Number.isNaN(parsed.getTime())) return;
    const datePart = wibShortDateFormatter.format(parsed);
    const clockPart = wibTimeFormatter.format(parsed).replace(/\./g, ":");
    syncEl.textContent = `Diperbarui ${datePart} · ${clockPart} WIB`;
    syncEl.hidden = false;
  }

  function renderWakaTime(wakatime, generatedAt) {
    let hasAnyWakaTime = false;

    if (
      wakatime &&
      typeof wakatime.total_seconds === "number" &&
      wakatime.total_seconds > 0
    ) {
      const totalHours = wakatime.total_seconds / 3600;
      const formattedHours =
        totalHours >= 100
          ? numberFormatter.format(Math.round(totalHours))
          : decimalFormatter.format(totalHours);

      if (wakatimeTotalEl) {
        wakatimeTotalEl.textContent = `${formattedHours} jam`;
      }
      if (wakatimePeriodEl) {
        wakatimePeriodEl.textContent = wakatime.range_start
          ? `sejak ${monthYearFormatter.format(parseIsoDate(wakatime.range_start))}`
          : "total tercatat";
      }
      if (wakatimeMetricEl) wakatimeMetricEl.hidden = false;
      hasAnyWakaTime = true;
    } else if (wakatimeMetricEl) {
      wakatimeMetricEl.hidden = true;
    }

    const today = wakatime && wakatime.today;
    if (today && typeof today.total_seconds === "number") {
      if (wakatimeTodayEl) {
        wakatimeTodayEl.textContent = formatDuration(today.total_seconds);
      }

      const generatedDate = generatedAt ? new Date(generatedAt) : null;
      const hasValidGenerated =
        generatedDate && !Number.isNaN(generatedDate.getTime());
      const nowWibIso = wibIsoDateFormatter.format(new Date());
      const isSameWibDay = !today.date || today.date === nowWibIso;

      if (wakatimeTodayLabelEl) {
        wakatimeTodayLabelEl.textContent = isSameWibDay
          ? "Coding hari ini"
          : "Coding terakhir";
      }
      if (wakatimeTodayPeriodEl) {
        if (isSameWibDay && hasValidGenerated) {
          const clock = wibTimeFormatter.format(generatedDate).replace(/\./g, ":");
          wakatimeTodayPeriodEl.textContent = `per ${clock} WIB`;
        } else if (today.date) {
          wakatimeTodayPeriodEl.textContent = shortDateFormatter.format(
            parseIsoDate(today.date),
          );
        } else {
          wakatimeTodayPeriodEl.textContent = "snapshot terakhir";
        }
      }
      if (wakatimeTodayMetricEl) wakatimeTodayMetricEl.hidden = false;
      hasAnyWakaTime = true;
    } else if (wakatimeTodayMetricEl) {
      wakatimeTodayMetricEl.hidden = true;
    }

    const last7 = wakatime && wakatime.last_7_days;
    if (last7 && typeof last7.daily_average_seconds === "number") {
      if (wakatimeAvgEl) {
        wakatimeAvgEl.textContent = formatDuration(last7.daily_average_seconds);
      }
      if (wakatimeAvgPeriodEl) {
        wakatimeAvgPeriodEl.textContent = "per hari · 7 hari";
      }
      if (wakatimeAvgMetricEl) wakatimeAvgMetricEl.hidden = false;
      hasAnyWakaTime = true;
    } else if (wakatimeAvgMetricEl) {
      wakatimeAvgMetricEl.hidden = true;
    }

    if (hasAnyWakaTime && subtitleEl) {
      subtitleEl.textContent =
        "Catatan kontribusi GitHub 12 bulan terakhir dan jam coding WakaTime.";
    }
    syncMetricLayout();
  }

  function renderGitHubCalendar(github) {
    if (!github || !Array.isArray(github.weeks) || github.weeks.length === 0) {
      throw new Error("GitHub contribution weeks unavailable");
    }

    const weeks = github.weeks;
    const weekCount = weeks.length;

    if (githubTotalEl) {
      githubTotalEl.textContent = numberFormatter.format(
        github.total_contributions ?? 0,
      );
    }

    let idleReadout =
      "Arahkan kursor atau ketuk kotak untuk melihat jumlah kontribusi per tanggal.";
    if (github.range && github.range.from && github.range.to) {
      const fromText = fullDateFormatter.format(parseIsoDate(github.range.from));
      const toText = fullDateFormatter.format(parseIsoDate(github.range.to));
      idleReadout = `${fromText} - ${toText} · Arahkan kursor atau ketuk kotak untuk detail`;
      if (githubPeriodEl) {
        githubPeriodEl.textContent = "12 bulan terakhir";
      }
    }

    const frame = document.createElement("div");
    frame.className = "activity-grid-frame";
    frame.style.setProperty("--weeks", String(weekCount));

    const cornerEl = document.createElement("div");
    cornerEl.className = "activity-corner";
    cornerEl.setAttribute("aria-hidden", "true");

    const monthsEl = document.createElement("div");
    monthsEl.className = "activity-months";
    monthsEl.setAttribute("aria-hidden", "true");

    let lastMonth = -1;
    let lastLabelCol = -4;
    weeks.forEach((week, weekIdx) => {
      if (!week.length) return;
      const anchorDay = parseIsoDate(week[Math.min(3, week.length - 1)].date);
      const month = anchorDay.getMonth();
      if (
        month !== lastMonth &&
        weekIdx - lastLabelCol >= 3 &&
        weekIdx <= weekCount - 3
      ) {
        const label = document.createElement("span");
        label.textContent = monthShortFormatter.format(anchorDay);
        label.style.gridColumn = `${weekIdx + 1} / span 3`;
        monthsEl.append(label);
        lastMonth = month;
        lastLabelCol = weekIdx;
      } else if (month !== lastMonth) {
        lastMonth = month;
      }
    });

    const weekdaysEl = document.createElement("div");
    weekdaysEl.className = "activity-weekdays";
    weekdaysEl.setAttribute("aria-hidden", "true");
    [
      { label: "Sen", row: 2 },
      { label: "Rab", row: 4 },
      { label: "Jum", row: 6 },
    ].forEach(({ label, row }) => {
      const span = document.createElement("span");
      span.textContent = label;
      span.style.gridRow = String(row);
      weekdaysEl.append(span);
    });

    const cellsEl = document.createElement("div");
    cellsEl.className = "activity-cells";

    const flatDays = [];
    const cellNodes = [];

    weeks.forEach((week, weekIdx) => {
      week.forEach((day) => {
        const parsed = parseIsoDate(day.date);
        const weekday = parsed.getDay();
        const cell = document.createElement("span");
        cell.className = "activity-cell";
        cell.dataset.level = String(day.level ?? 0);
        cell.dataset.index = String(flatDays.length);
        cell.style.gridColumn = String(weekIdx + 1);
        cell.style.gridRow = String(weekday + 1);
        cell.setAttribute("title", formatDayReadout(day));

        flatDays.push(day);
        cellNodes.push(cell);
        cellsEl.append(cell);
      });
    });

    frame.append(cornerEl, monthsEl, weekdaysEl, cellsEl);

    if (calendarEl) {
      calendarEl.replaceChildren(frame);
      calendarEl.setAttribute(
        "aria-label",
        `Kalender kontribusi GitHub: ${numberFormatter.format(github.total_contributions ?? 0)} kontribusi dalam 12 bulan terakhir. Gunakan tombol panah untuk menelusuri hari.`,
      );
    }

    let activeIndex = -1;
    function setActive(index) {
      if (activeIndex >= 0 && cellNodes[activeIndex]) {
        cellNodes[activeIndex].classList.remove("is-active");
      }
      activeIndex = index;
      if (activeIndex >= 0 && cellNodes[activeIndex]) {
        cellNodes[activeIndex].classList.add("is-active");
        if (readoutEl) {
          readoutEl.textContent = formatDayReadout(flatDays[activeIndex]);
        }
      } else if (readoutEl) {
        readoutEl.textContent = idleReadout;
      }
    }

    if (readoutEl) readoutEl.textContent = idleReadout;

    cellsEl.addEventListener("pointerover", (event) => {
      const target = event.target.closest(".activity-cell");
      if (!target) return;
      setActive(Number(target.dataset.index));
    });

    cellsEl.addEventListener("click", (event) => {
      const target = event.target.closest(".activity-cell");
      if (!target) return;
      setActive(Number(target.dataset.index));
    });

    cellsEl.addEventListener("pointerleave", () => {
      if (document.activeElement !== calendarEl) {
        setActive(-1);
      }
    });

    if (calendarEl) {
      calendarEl.addEventListener("keydown", (event) => {
        if (!flatDays.length) return;
        const deltas = {
          ArrowUp: -1,
          ArrowDown: 1,
          ArrowLeft: -7,
          ArrowRight: 7,
        };
        if (event.key in deltas) {
          event.preventDefault();
          const start = activeIndex < 0 ? flatDays.length - 1 : activeIndex;
          const next = Math.max(
            0,
            Math.min(flatDays.length - 1, start + deltas[event.key]),
          );
          setActive(next);
          cellNodes[next]?.scrollIntoView({
            block: "nearest",
            inline: "nearest",
          });
        } else if (event.key === "Home") {
          event.preventDefault();
          setActive(0);
          cellNodes[0]?.scrollIntoView({ block: "nearest", inline: "nearest" });
        } else if (event.key === "End") {
          event.preventDefault();
          setActive(flatDays.length - 1);
          cellNodes[flatDays.length - 1]?.scrollIntoView({
            block: "nearest",
            inline: "nearest",
          });
        } else if (event.key === "Escape") {
          setActive(-1);
        }
      });

      calendarEl.addEventListener("blur", () => {
        setActive(-1);
      });
    }

    if (scrollEl && scrollEl.scrollWidth > scrollEl.clientWidth) {
      scrollEl.scrollLeft = scrollEl.scrollWidth;
    }
  }

  function renderActivityError() {
    if (githubTotalEl) githubTotalEl.textContent = "-";
    syncMetricLayout();
    if (calendarEl) {
      const msg = document.createElement("p");
      msg.className = "activity-state";
      msg.textContent =
        "Data aktivitas tidak dapat dimuat saat ini. Lihat riwayat kontribusi langsung di profil GitHub.";
      calendarEl.replaceChildren(msg);
    }
    if (readoutEl) {
      readoutEl.textContent = "Data aktivitas belum tersedia.";
    }
  }

  fetch("assets/data/activity.json")
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then((data) => {
      renderSyncStamp(data.generated_at);
      renderGitHubCalendar(data.github);
      renderWakaTime(data.wakatime, data.generated_at);
    })
    .catch(() => {
      renderActivityError();
    });
}
