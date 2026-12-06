/**
 * 我的学期日程 —— 学期校历 + 课程表管理系统
 * 纯前端实现：HTML + CSS + 原生 JavaScript
 * 数据全部保存在浏览器 localStorage 中，不依赖任何后端、框架或 CDN。
 */
(function () {
  'use strict';

  /* =========================================================
     一、常量定义
     ========================================================= */

  // localStorage 的键名（带版本号，方便以后升级数据结构）
  var STORAGE_KEY_EVENTS = 'campus-calendar:events:v1';
  var STORAGE_KEY_COURSES = 'campus-calendar:courses:v1';
  var DATA_VERSION = 1;

  // 日程分类：固定四种颜色，与 style.css 中的变量一一对应
  var CATEGORY_MAP = {
    course: { label: '课程', key: 'course' },
    exam: { label: '考试', key: 'exam' },
    contest: { label: '竞赛', key: 'contest' },
    personal: { label: '个人安排', key: 'personal' }
  };
  var CATEGORY_KEYS = ['course', 'exam', 'contest', 'personal'];

  // 星期表（周一为第 1 天，符合国内课表习惯）
  var WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  var WEEKDAY_FULL = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

  // 课程时间段（课表按这些时间段排课）
  var TIME_SLOTS = [
    { id: 'p1', label: '第 1-2 节', start: '08:00', end: '09:40' },
    { id: 'p2', label: '第 3-4 节', start: '10:00', end: '11:40' },
    { id: 'p3', label: '第 5-6 节', start: '14:00', end: '15:40' },
    { id: 'p4', label: '第 7-8 节', start: '16:00', end: '17:40' },
    { id: 'p5', label: '第 9-10 节', start: '19:00', end: '20:40' }
  ];
  var SLOT_MAP = {};
  TIME_SLOTS.forEach(function (slot) {
    SLOT_MAP[slot.id] = slot;
  });

  // 月视图每个格子最多显示几条日程文字
  var MAX_CHIPS = 3;
  // 手机端每个格子最多显示几个色点
  var MAX_DOTS = 4;

  var TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
  var DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

  /* =========================================================
     二、全局状态与 DOM 缓存
     ========================================================= */

  var state = {
    view: 'month',        // 当前视图：month / week
    cursorDate: new Date(), // 月历当前显示的月份（取该月 1 号）
    selectedDate: '',     // 弹窗中正在操作的日期，格式 YYYY-MM-DD
    editingEventId: null, // 正在编辑的日程 id（null 表示新建）
    events: [],           // 全部日程
    courses: []           // 全部课程
  };

  var dom = {};
  var toastTimer = null;

  /* =========================================================
     三、入口
     ========================================================= */

  init();

  function init() {
    cacheDom();
    if (!dom.monthGrid) {
      return; // 页面结构异常时直接退出，避免报错
    }
    buildWeekdayRow();
    buildLegend();
    buildCourseSelects();
    syncCategoryPicker();
    bindEvents();
    loadData();
    state.cursorDate = startOfMonth(new Date());
    renderAll();
  }

  /** 缓存所有需要操作的 DOM 节点 */
  function cacheDom() {
    dom.monthView = document.getElementById('monthView');
    dom.weekView = document.getElementById('weekView');
    dom.monthLabel = document.getElementById('monthLabel');
    dom.weekdayRow = document.getElementById('weekdayRow');
    dom.monthGrid = document.getElementById('monthGrid');
    dom.legend = document.getElementById('legend');
    dom.timetable = document.getElementById('timetable');

    dom.prevMonth = document.getElementById('prevMonth');
    dom.nextMonth = document.getElementById('nextMonth');
    dom.todayBtn = document.getElementById('todayBtn');
    dom.exportBtn = document.getElementById('exportBtn');
    dom.importBtn = document.getElementById('importBtn');
    dom.importFile = document.getElementById('importFile');
    dom.addCourseBtn = document.getElementById('addCourseBtn');

    dom.dayModal = document.getElementById('dayModal');
    dom.dayModalTitle = document.getElementById('dayModalTitle');
    dom.dayEventList = document.getElementById('dayEventList');
    dom.addEventFromDay = document.getElementById('addEventFromDay');

    dom.eventModal = document.getElementById('eventModal');
    dom.eventModalTitle = document.getElementById('eventModalTitle');
    dom.eventForm = document.getElementById('eventForm');
    dom.eventId = document.getElementById('eventId');
    dom.eventTitle = document.getElementById('eventTitle');
    dom.eventStart = document.getElementById('eventStart');
    dom.eventEnd = document.getElementById('eventEnd');
    dom.eventNote = document.getElementById('eventNote');
    dom.eventDateLabel = document.getElementById('eventDateLabel');

    dom.courseModal = document.getElementById('courseModal');
    dom.courseModalTitle = document.getElementById('courseModalTitle');
    dom.courseForm = document.getElementById('courseForm');
    dom.courseId = document.getElementById('courseId');
    dom.courseName = document.getElementById('courseName');
    dom.courseDay = document.getElementById('courseDay');
    dom.courseSlot = document.getElementById('courseSlot');
    dom.courseLocation = document.getElementById('courseLocation');
    dom.courseTeacher = document.getElementById('courseTeacher');

    dom.toast = document.getElementById('toast');
  }

  /* =========================================================
     四、静态结构构建
     ========================================================= */

  function buildWeekdayRow() {
    dom.weekdayRow.innerHTML = WEEKDAY_LABELS.map(function (label) {
      return '<div class="weekday-cell">' + label + '</div>';
    }).join('');
  }

  function buildLegend() {
    dom.legend.innerHTML = CATEGORY_KEYS.map(function (key) {
      return '<span class="legend-item">' +
        '<i class="legend-dot cat-' + key + '"></i>' +
        CATEGORY_MAP[key].label +
        '</span>';
    }).join('');
  }

  function buildCourseSelects() {
    dom.courseDay.innerHTML = WEEKDAY_LABELS.map(function (label, index) {
      return '<option value="' + (index + 1) + '">' + label + '</option>';
    }).join('');

    dom.courseSlot.innerHTML = TIME_SLOTS.map(function (slot) {
      return '<option value="' + slot.id + '">' + slot.label +
        '（' + slot.start + '-' + slot.end + '）</option>';
    }).join('');
  }

  /* =========================================================
     五、数据存取（localStorage）
     ========================================================= */

  /** 读取本地数据；首次访问时写入示例数据，方便演示 */
  function loadData() {
    var rawEvents = null;
    var rawCourses = null;
    try {
      rawEvents = localStorage.getItem(STORAGE_KEY_EVENTS);
      rawCourses = localStorage.getItem(STORAGE_KEY_COURSES);
    } catch (err) {
      showToast('浏览器禁用了本地存储，数据将无法保存');
    }

    var isFirstRun = rawEvents === null && rawCourses === null;

    state.events = normalizeEvents(safeParse(rawEvents, []));
    state.courses = normalizeCourses(safeParse(rawCourses, []));

    if (isFirstRun) {
      var sample = createSampleData();
      state.events = sample.events;
      state.courses = sample.courses;
      persist();
    }
  }

  /** 写入 localStorage */
  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(state.events));
      localStorage.setItem(STORAGE_KEY_COURSES, JSON.stringify(state.courses));
    } catch (err) {
      console.warn('[campus-calendar] 本地保存失败：', err);
      showToast('保存失败：浏览器可能禁止了 localStorage');
    }
  }

  /** JSON 解析失败时返回默认值 */
  function safeParse(raw, fallback) {
    if (!raw) {
      return fallback;
    }
    try {
      var value = JSON.parse(raw);
      return value === null || value === undefined ? fallback : value;
    } catch (err) {
      console.warn('[campus-calendar] 数据解析失败，已使用空数据：', err);
      return fallback;
    }
  }

  /** 校验并规范化日程数组（也用于导入备份） */
  function normalizeEvents(items) {
    if (!Array.isArray(items)) {
      return [];
    }
    var seen = {};
    var result = [];
    items.forEach(function (item) {
      if (!item || typeof item !== 'object') {
        return;
      }
      var date = String(item.date || '');
      var title = String(item.title || '').trim();
      if (!DATE_PATTERN.test(date) || !title) {
        return;
      }
      var category = CATEGORY_MAP[item.category] ? item.category : 'personal';
      var startTime = TIME_PATTERN.test(String(item.startTime)) ? String(item.startTime) : '09:00';
      var endTime = TIME_PATTERN.test(String(item.endTime)) ? String(item.endTime) : '';
      var id = String(item.id || '') || uid();
      if (seen[id]) {
        id = uid();
      }
      seen[id] = true;
      result.push({
        id: id,
        date: date,
        title: title,
        startTime: startTime,
        endTime: endTime,
        category: category,
        note: String(item.note || '')
      });
    });
    return result;
  }

  /** 校验并规范化课程数组（也用于导入备份） */
  function normalizeCourses(items) {
    if (!Array.isArray(items)) {
      return [];
    }
    var seen = {};
    var result = [];
    items.forEach(function (item) {
      if (!item || typeof item !== 'object') {
        return;
      }
      var name = String(item.name || '').trim();
      var day = parseInt(item.day, 10);
      if (!name || isNaN(day) || day < 1 || day > 7) {
        return;
      }
      var slotId = SLOT_MAP[item.slotId] ? item.slotId : TIME_SLOTS[0].id;
      var id = String(item.id || '') || uid();
      if (seen[id]) {
        id = uid();
      }
      seen[id] = true;
      result.push({
        id: id,
        name: name,
        day: day,
        slotId: slotId,
        location: String(item.location || ''),
        teacher: String(item.teacher || '')
      });
    });
    return result;
  }

  /* =========================================================
     六、示例数据（首次打开时写入）
     ========================================================= */

  function createSampleData() {
    var today = new Date();
    var year = today.getFullYear();
    var month = today.getMonth();
    var daysInMonth = new Date(year, month + 1, 0).getDate();

    // 把「本月第 n 天」转成 YYYY-MM-DD（超出月末自动夹紧）
    function dayISO(n) {
      var day = Math.min(Math.max(n, 1), daysInMonth);
      return toISODate(new Date(year, month, day));
    }

    var events = [
      {
        id: uid(),
        date: dayISO(3),
        title: '英语四级报名截止',
        startTime: '10:00',
        endTime: '10:30',
        category: 'personal',
        note: '记得上传证件照并缴费'
      },
      {
        id: uid(),
        date: dayISO(5),
        title: '小组项目讨论',
        startTime: '19:00',
        endTime: '20:30',
        category: 'course',
        note: '线上会议，提前把原型发到群里'
      },
      {
        id: uid(),
        date: dayISO(12),
        title: '概率论期中考试',
        startTime: '09:00',
        endTime: '11:00',
        category: 'exam',
        note: '教二-108，带学生证和计算器'
      },
      {
        id: uid(),
        date: dayISO(18),
        title: '数学建模竞赛',
        startTime: '14:00',
        endTime: '17:00',
        category: 'contest',
        note: '三人一队，在图书馆研讨间集合'
      },
      {
        id: uid(),
        date: dayISO(today.getDate()),
        title: '社团招新值班',
        startTime: '16:00',
        endTime: '18:00',
        category: 'personal',
        note: '带上宣传板，结束后一起吃饭'
      }
    ];

    var courses = [
      { id: uid(), name: '高等数学', day: 1, slotId: 'p1', location: '教三-201', teacher: '李老师' },
      { id: uid(), name: '大学英语', day: 2, slotId: 'p2', location: '外语楼-305', teacher: '王老师' },
      { id: uid(), name: '数据结构', day: 3, slotId: 'p3', location: '计算机楼-402', teacher: '张老师' },
      { id: uid(), name: '概率论与数理统计', day: 4, slotId: 'p1', location: '教二-108', teacher: '刘老师' },
      { id: uid(), name: '体育（篮球）', day: 5, slotId: 'p4', location: '东区体育场', teacher: '陈老师' }
    ];

    return { events: events, courses: courses };
  }

  /* =========================================================
     七、渲染：月历
     ========================================================= */

  function renderAll() {
    renderMonth();
    renderTimetable();
  }

  function renderMonth() {
    var year = state.cursorDate.getFullYear();
    var month = state.cursorDate.getMonth();

    dom.monthLabel.textContent = year + ' 年 ' + (month + 1) + ' 月';

    var firstDay = new Date(year, month, 1);
    // 转成「周一为第一列」的偏移量：0 = 周一
    var offset = (firstDay.getDay() + 6) % 7;
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var prevMonthDays = new Date(year, month, 0).getDate();
    var totalCells = Math.ceil((offset + daysInMonth) / 7) * 7;
    var todayISO = toISODate(new Date());

    var html = '';
    for (var i = 0; i < totalCells; i++) {
      var dayIndex = i - offset;
      var cellDate;
      var isOtherMonth = false;

      if (dayIndex < 0) {
        cellDate = new Date(year, month - 1, prevMonthDays + dayIndex + 1);
        isOtherMonth = true;
      } else if (dayIndex >= daysInMonth) {
        cellDate = new Date(year, month + 1, dayIndex - daysInMonth + 1);
        isOtherMonth = true;
      } else {
        cellDate = new Date(year, month, dayIndex + 1);
      }

      var iso = toISODate(cellDate);
      var dayEvents = getEventsByDate(iso);

      html += buildDayCell(cellDate, iso, dayEvents, isOtherMonth, iso === todayISO);
    }

    dom.monthGrid.innerHTML = html;
  }

  /** 生成一个月历格子 */
  function buildDayCell(dateObj, iso, dayEvents, isOtherMonth, isToday) {
    var className = 'day-cell';
    if (isOtherMonth) {
      className += ' is-other';
    }
    if (isToday) {
      className += ' is-today';
    }

    // 桌面端：带时间的文字 chip
    var chipsHtml = dayEvents.slice(0, MAX_CHIPS).map(function (event) {
      return '<span class="chip cat-' + event.category + '" title="' +
        escapeHtml(event.title) + '">' +
        escapeHtml(event.startTime) + ' ' + escapeHtml(event.title) +
        '</span>';
    }).join('');

    if (dayEvents.length > MAX_CHIPS) {
      chipsHtml += '<span class="chip-more">+' + (dayEvents.length - MAX_CHIPS) + ' 条</span>';
    }

    // 手机端：只显示彩色小圆点
    var dotsHtml = dayEvents.slice(0, MAX_DOTS).map(function (event) {
      return '<i class="day-dot cat-' + event.category + '"></i>';
    }).join('');

    return '<div class="' + className + '" data-date="' + iso + '"' +
      ' role="button" tabindex="0"' +
      ' aria-label="' + iso + '，共 ' + dayEvents.length + ' 条日程">' +
      '<div class="day-top"><span class="day-number">' + dateObj.getDate() + '</span></div>' +
      '<div class="day-chips">' + chipsHtml + '</div>' +
      '<div class="day-dots">' + dotsHtml + '</div>' +
      '</div>';
  }

  /* =========================================================
     八、渲染：课程表
     ========================================================= */

  function renderTimetable() {
    // 今天是周几（1-7，周一为 1）
    var todayWeekday = ((new Date().getDay() + 6) % 7) + 1;

    var html = '<div class="tt-corner">时间</div>';
    WEEKDAY_LABELS.forEach(function (label, index) {
      var dayNumber = index + 1;
      html += '<div class="tt-head' + (dayNumber === todayWeekday ? ' is-today' : '') + '">' +
        label + '</div>';
    });

    TIME_SLOTS.forEach(function (slot) {
      html += '<div class="tt-time">' +
        '<span class="tt-time-label">' + slot.label + '</span>' +
        '<span class="tt-time-range">' + slot.start + '-' + slot.end + '</span>' +
        '</div>';

      for (var day = 1; day <= 7; day++) {
        var dayCourses = state.courses.filter(function (course) {
          return course.day === day && course.slotId === slot.id;
        });

        var cellClass = 'tt-cell' + (day === todayWeekday ? ' is-today-col' : '');

        html += '<div class="' + cellClass + '" data-day="' + day + '" data-slot="' + slot.id + '">' +
          dayCourses.map(buildCourseBlock).join('') +
          '</div>';
      }
    });

    dom.timetable.innerHTML = html;
  }

  function buildCourseBlock(course) {
    var meta = '';
    if (course.location) {
      meta += '<div class="course-meta">' + escapeHtml(course.location) + '</div>';
    }
    if (course.teacher) {
      meta += '<div class="course-meta">' + escapeHtml(course.teacher) + '</div>';
    }

    return '<div class="course-block" data-course-id="' + course.id + '" tabindex="0"' +
      ' title="点击编辑课程">' +
      '<button class="course-remove" type="button" data-remove-course="' + course.id +
      '" aria-label="删除课程 ' + escapeHtml(course.name) + '">×</button>' +
      '<div class="course-name">' + escapeHtml(course.name) + '</div>' +
      meta +
      '</div>';
  }

  /* =========================================================
     九、弹窗管理
     ========================================================= */

  function openModal(modal) {
    if (!modal) {
      return;
    }
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
  }

  function closeModal(modal) {
    if (!modal) {
      return;
    }
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    if (!document.querySelector('.modal.is-open')) {
      document.body.classList.remove('modal-open');
    }
  }

  /** 打开「某天日程」弹窗 */
  function openDayModal(iso) {
    var dateObj = parseISODate(iso);
    if (!dateObj) {
      return;
    }
    state.selectedDate = iso;
    dom.dayModalTitle.textContent = formatChineseDate(dateObj);
    renderDayEventList();
    openModal(dom.dayModal);
  }

  function renderDayEventList() {
    var events = getEventsByDate(state.selectedDate);

    if (!events.length) {
      dom.dayEventList.innerHTML = '<p class="empty-tip">这天还没有日程，点下面的按钮记一条吧。</p>';
      return;
    }

    dom.dayEventList.innerHTML = events.map(function (event) {
      var category = CATEGORY_MAP[event.category];
      var timeText = event.startTime + (event.endTime ? ' - ' + event.endTime : '');
      var noteHtml = event.note
        ? '<div class="event-note">' + escapeHtml(event.note) + '</div>'
        : '';

      return '<div class="event-item" data-event-id="' + event.id + '">' +
        '<i class="event-dot cat-' + event.category + '"></i>' +
        '<div class="event-main">' +
        '<div class="event-title">' + escapeHtml(event.title) + '</div>' +
        '<div class="event-meta">' + timeText + ' · ' + category.label + '</div>' +
        noteHtml +
        '</div>' +
        '<div class="event-actions">' +
        '<button class="btn tiny" type="button" data-edit-event="' + event.id + '">编辑</button>' +
        '<button class="btn tiny danger" type="button" data-delete-event="' + event.id + '">删除</button>' +
        '</div>' +
        '</div>';
    }).join('');
  }

  /** 打开日程表单：编辑已有 id，或新建（id 为空） */
  function openEventModal(eventId) {
    dom.eventForm.reset();
    dom.eventId.value = '';
    state.editingEventId = null;

    if (eventId) {
      var event = findEvent(eventId);
      if (!event) {
        return;
      }
      state.editingEventId = eventId;
      dom.eventModalTitle.textContent = '编辑日程';
      dom.eventId.value = event.id;
      dom.eventTitle.value = event.title;
      dom.eventStart.value = event.startTime;
      dom.eventEnd.value = event.endTime || '';
      dom.eventNote.value = event.note || '';
      setCategoryRadio(event.category);
    } else {
      dom.eventModalTitle.textContent = '添加日程';
      dom.eventStart.value = '09:00';
      dom.eventEnd.value = '10:00';
      setCategoryRadio('course');
    }

    var dateObj = parseISODate(state.selectedDate);
    dom.eventDateLabel.textContent = dateObj ? formatChineseDate(dateObj) : '';
    openModal(dom.eventModal);
    dom.eventTitle.focus();
  }

  function setCategoryRadio(category) {
    var radio = dom.eventForm.querySelector(
      'input[name="eventCategory"][value="' + category + '"]'
    );
    if (radio) {
      radio.checked = true;
    }
    syncCategoryPicker();
  }

  /** 把单选框的选中状态同步到外层 label 的 .is-checked 类 */
  function syncCategoryPicker() {
    if (!dom.eventForm) {
      return;
    }
    dom.eventForm.querySelectorAll('.cat-option').forEach(function (option) {
      var input = option.querySelector('input[type="radio"]');
      option.classList.toggle('is-checked', !!(input && input.checked));
    });
  }

  /** 打开课程表单 */
  function openCourseModal(options) {
    options = options || {};
    dom.courseForm.reset();
    dom.courseId.value = '';

    if (options.mode === 'edit' && options.courseId) {
      var course = findCourse(options.courseId);
      if (!course) {
        return;
      }
      dom.courseModalTitle.textContent = '编辑课程';
      dom.courseId.value = course.id;
      dom.courseName.value = course.name;
      dom.courseDay.value = String(course.day);
      dom.courseSlot.value = course.slotId;
      dom.courseLocation.value = course.location || '';
      dom.courseTeacher.value = course.teacher || '';
    } else {
      dom.courseModalTitle.textContent = '添加课程';
      if (options.day) {
        dom.courseDay.value = String(options.day);
      }
      if (options.slotId) {
        dom.courseSlot.value = options.slotId;
      }
    }

    openModal(dom.courseModal);
    dom.courseName.focus();
  }

  /* =========================================================
     十、增删改操作
     ========================================================= */

  function handleEventSubmit(event) {
    event.preventDefault();

    var title = dom.eventTitle.value.trim();
    if (!title) {
      showToast('请先填写日程标题');
      dom.eventTitle.focus();
      return;
    }

    var startTime = dom.eventStart.value || '09:00';
    var endTime = dom.eventEnd.value || '';

    if (!TIME_PATTERN.test(startTime)) {
      showToast('开始时间格式不正确');
      return;
    }
    if (endTime && !TIME_PATTERN.test(endTime)) {
      showToast('结束时间格式不正确');
      return;
    }
    if (endTime && endTime <= startTime) {
      showToast('结束时间要晚于开始时间');
      dom.eventEnd.focus();
      return;
    }

    var checked = dom.eventForm.querySelector('input[name="eventCategory"]:checked');
    var category = checked && CATEGORY_MAP[checked.value] ? checked.value : 'course';

    var payload = {
      date: state.selectedDate,
      title: title,
      startTime: startTime,
      endTime: endTime,
      category: category,
      note: dom.eventNote.value.trim()
    };

    if (state.editingEventId) {
      var target = findEvent(state.editingEventId);
      if (target) {
        Object.keys(payload).forEach(function (key) {
          target[key] = payload[key];
        });
      }
      showToast('日程已更新');
    } else {
      payload.id = uid();
      state.events.push(payload);
      showToast('日程已添加');
    }

    persist();
    closeModal(dom.eventModal);
    renderAll();

    // 如果是从「某天日程」弹窗里打开的，保存后刷新那天的列表
    if (dom.dayModal.classList.contains('is-open')) {
      renderDayEventList();
    }
  }

  function deleteEvent(eventId) {
    var target = findEvent(eventId);
    if (!target) {
      return;
    }
    if (!window.confirm('确定删除日程「' + target.title + '」吗？')) {
      return;
    }
    state.events = state.events.filter(function (item) {
      return item.id !== eventId;
    });
    persist();
    renderAll();
    if (dom.dayModal.classList.contains('is-open')) {
      renderDayEventList();
    }
    showToast('已删除日程');
  }

  function handleCourseSubmit(event) {
    event.preventDefault();

    var name = dom.courseName.value.trim();
    if (!name) {
      showToast('请先填写课程名');
      dom.courseName.focus();
      return;
    }

    var day = parseInt(dom.courseDay.value, 10);
    var slotId = dom.courseSlot.value;
    if (isNaN(day) || day < 1 || day > 7) {
      showToast('请选择星期');
      return;
    }
    if (!SLOT_MAP[slotId]) {
      showToast('请选择上课时间段');
      return;
    }

    var payload = {
      name: name,
      day: day,
      slotId: slotId,
      location: dom.courseLocation.value.trim(),
      teacher: dom.courseTeacher.value.trim()
    };

    var editingId = dom.courseId.value;
    if (editingId) {
      var target = findCourse(editingId);
      if (target) {
        Object.keys(payload).forEach(function (key) {
          target[key] = payload[key];
        });
      }
      showToast('课程已更新');
    } else {
      payload.id = uid();
      state.courses.push(payload);
      showToast('课程已添加');
    }

    persist();
    closeModal(dom.courseModal);
    renderAll();
  }

  function deleteCourse(courseId) {
    var target = findCourse(courseId);
    if (!target) {
      return;
    }
    if (!window.confirm('确定删除课程「' + target.name + '」吗？')) {
      return;
    }
    state.courses = state.courses.filter(function (item) {
      return item.id !== courseId;
    });
    persist();
    renderAll();
    showToast('已删除课程');
  }

  /* =========================================================
     十一、导入 / 导出
     ========================================================= */

  function handleExport() {
    var payload = {
      app: 'campus-calendar',
      version: DATA_VERSION,
      exportedAt: new Date().toISOString(),
      events: state.events,
      courses: state.courses
    };

    var blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8'
    });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'campus-calendar-backup-' + toISODate(new Date()) + '.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
    showToast('已导出备份文件');
  }

  function handleImportFile(file) {
    if (!file) {
      return;
    }
    var reader = new FileReader();

    reader.onload = function () {
      var data;
      try {
        data = JSON.parse(String(reader.result));
      } catch (err) {
        window.alert('导入失败：这不是一个合法的 JSON 文件。');
        return;
      }

      if (!data || !Array.isArray(data.events) || !Array.isArray(data.courses)) {
        window.alert('导入失败：文件缺少 events / courses 字段，可能不是本项目的备份。');
        return;
      }

      var events = normalizeEvents(data.events);
      var courses = normalizeCourses(data.courses);

      var confirmed = window.confirm(
        '导入后将覆盖当前数据：' + events.length + ' 条日程、' +
        courses.length + ' 门课程。确定继续吗？'
      );
      if (!confirmed) {
        return;
      }

      state.events = events;
      state.courses = courses;
      persist();
      renderAll();
      showToast('导入成功');

      if (dom.dayModal.classList.contains('is-open')) {
        closeModal(dom.dayModal);
      }
    };

    reader.onerror = function () {
      window.alert('读取文件失败，请重试或换一个文件。');
    };

    reader.readAsText(file, 'utf-8');
  }

  /* =========================================================
     十二、事件绑定
     ========================================================= */

  function bindEvents() {
    // 切换视图
    document.querySelectorAll('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        switchView(tab.dataset.view);
      });
    });

    // 月份切换
    dom.prevMonth.addEventListener('click', function () {
      shiftMonth(-1);
    });
    dom.nextMonth.addEventListener('click', function () {
      shiftMonth(1);
    });
    dom.todayBtn.addEventListener('click', function () {
      state.cursorDate = startOfMonth(new Date());
      renderMonth();
    });

    // 月历格子：点击 / 键盘进入某天日程
    dom.monthGrid.addEventListener('click', function (event) {
      var cell = event.target.closest('.day-cell');
      if (cell) {
        handleDayCellClick(cell.dataset.date);
      }
    });
    dom.monthGrid.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') {
        return;
      }
      var cell = event.target.closest('.day-cell');
      if (cell) {
        event.preventDefault();
        handleDayCellClick(cell.dataset.date);
      }
    });

    // 某天日程弹窗：编辑 / 删除 / 新增
    dom.dayEventList.addEventListener('click', function (event) {
      var editBtn = event.target.closest('[data-edit-event]');
      if (editBtn) {
        openEventModal(editBtn.dataset.editEvent);
        return;
      }
      var deleteBtn = event.target.closest('[data-delete-event]');
      if (deleteBtn) {
        deleteEvent(deleteBtn.dataset.deleteEvent);
      }
    });
    dom.addEventFromDay.addEventListener('click', function () {
      openEventModal(null);
    });

    // 日程 / 课程表单提交
    dom.eventForm.addEventListener('submit', handleEventSubmit);
    dom.courseForm.addEventListener('submit', handleCourseSubmit);

    // 切换分类时同步颜色高亮
    dom.eventForm.addEventListener('change', function (event) {
      if (event.target && event.target.name === 'eventCategory') {
        syncCategoryPicker();
      }
    });

    // 课程表：添加课程 / 编辑课程 / 删除课程
    dom.addCourseBtn.addEventListener('click', function () {
      openCourseModal({ mode: 'create', day: ((new Date().getDay() + 6) % 7) + 1 });
    });
    dom.timetable.addEventListener('click', function (event) {
      var removeBtn = event.target.closest('[data-remove-course]');
      if (removeBtn) {
        event.stopPropagation();
        deleteCourse(removeBtn.dataset.removeCourse);
        return;
      }
      var block = event.target.closest('.course-block');
      if (block) {
        openCourseModal({ mode: 'edit', courseId: block.dataset.courseId });
        return;
      }
      var cell = event.target.closest('.tt-cell');
      if (cell) {
        openCourseModal({
          mode: 'create',
          day: parseInt(cell.dataset.day, 10),
          slotId: cell.dataset.slot
        });
      }
    });
    dom.timetable.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') {
        return;
      }
      var block = event.target.closest('.course-block');
      if (block) {
        event.preventDefault();
        openCourseModal({ mode: 'edit', courseId: block.dataset.courseId });
      }
    });

    // 导出 / 导入
    dom.exportBtn.addEventListener('click', handleExport);
    dom.importBtn.addEventListener('click', function () {
      dom.importFile.click();
    });
    dom.importFile.addEventListener('change', function () {
      var file = dom.importFile.files && dom.importFile.files[0];
      handleImportFile(file);
      dom.importFile.value = ''; // 允许重复选择同一个文件
    });

    // 关闭按钮 / 点击遮罩 / Esc 关闭弹窗
    document.addEventListener('click', function (event) {
      var closeBtn = event.target.closest('[data-close]');
      if (closeBtn) {
        var modal = closeBtn.closest('.modal');
        if (modal) {
          closeModal(modal);
        }
      }
    });
    document.querySelectorAll('.modal').forEach(function (modal) {
      modal.addEventListener('click', function (event) {
        if (event.target === modal) {
          closeModal(modal);
        }
      });
    });
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') {
        return;
      }
      var opened = document.querySelectorAll('.modal.is-open');
      if (opened.length) {
        closeModal(opened[opened.length - 1]);
      }
    });
  }

  function switchView(view) {
    if (view !== 'month' && view !== 'week') {
      return;
    }
    state.view = view;

    document.querySelectorAll('.tab').forEach(function (tab) {
      var active = tab.dataset.view === view;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    dom.monthView.classList.toggle('hidden', view !== 'month');
    dom.weekView.classList.toggle('hidden', view !== 'week');

    if (view === 'week') {
      renderTimetable();
    } else {
      renderMonth();
    }
  }

  function shiftMonth(delta) {
    state.cursorDate = new Date(
      state.cursorDate.getFullYear(),
      state.cursorDate.getMonth() + delta,
      1
    );
    renderMonth();
  }

  function handleDayCellClick(iso) {
    var dateObj = parseISODate(iso);
    if (!dateObj) {
      return;
    }
    // 点击上/下月的格子时，顺带把月历切到对应月份
    if (
      dateObj.getFullYear() !== state.cursorDate.getFullYear() ||
      dateObj.getMonth() !== state.cursorDate.getMonth()
    ) {
      state.cursorDate = new Date(dateObj.getFullYear(), dateObj.getMonth(), 1);
      renderMonth();
    }
    openDayModal(iso);
  }

  /* =========================================================
     十三、工具函数
     ========================================================= */

  /** 生成一个足够唯一的本地 id */
  function uid() {
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function pad2(number) {
    return number < 10 ? '0' + number : String(number);
  }

  /** Date → YYYY-MM-DD */
  function toISODate(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  /** YYYY-MM-DD → Date（非法返回 null） */
  function parseISODate(iso) {
    if (!DATE_PATTERN.test(String(iso))) {
      return null;
    }
    var parts = String(iso).split('-');
    var year = parseInt(parts[0], 10);
    var month = parseInt(parts[1], 10) - 1;
    var day = parseInt(parts[2], 10);
    var date = new Date(year, month, day);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month ||
      date.getDate() !== day
    ) {
      return null;
    }
    return date;
  }

  function startOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  function formatChineseDate(date) {
    return date.getFullYear() + ' 年 ' + (date.getMonth() + 1) + ' 月 ' +
      date.getDate() + ' 日 · ' + WEEKDAY_FULL[date.getDay()];
  }

  function getEventsByDate(iso) {
    return state.events
      .filter(function (event) {
        return event.date === iso;
      })
      .sort(function (a, b) {
        return a.startTime.localeCompare(b.startTime);
      });
  }

  function findEvent(id) {
    for (var i = 0; i < state.events.length; i++) {
      if (state.events[i].id === id) {
        return state.events[i];
      }
    }
    return null;
  }

  function findCourse(id) {
    for (var i = 0; i < state.courses.length; i++) {
      if (state.courses[i].id === id) {
        return state.courses[i];
      }
    }
    return null;
  }

  /** 转义用户输入，避免 XSS / HTML 结构被破坏 */
  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** 底部轻提示 */
  function showToast(message) {
    if (!dom.toast) {
      return;
    }
    dom.toast.textContent = message;
    dom.toast.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      dom.toast.classList.remove('is-show');
    }, 2200);
  }
})();
