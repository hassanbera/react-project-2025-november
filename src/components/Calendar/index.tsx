/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable prefer-const */
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useEffect, useRef, useState, useMemo } from "react";
import { useDispatch } from "react-redux";
import FullCalendar from "@fullcalendar/react";
import interactionPlugin from "@fullcalendar/interaction";
import dayGridPlugin from "@fullcalendar/daygrid";
import type { EventInput, EventDropArg } from "@fullcalendar/core/index.js";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import isSameOrBefore from "dayjs/plugin/isSameOrBefore";
import customParseFormat from "dayjs/plugin/customParseFormat";

import type { ScheduleInstance } from "../../models/schedule";
import type { UserInstance } from "../../models/user";
import { updateAssignment } from "../../store/schedule/actions";
import "../profileCalendar.scss";

dayjs.extend(utc);
dayjs.extend(isSameOrBefore);
dayjs.extend(customParseFormat);

type CalendarContainerProps = {
  schedule: ScheduleInstance;
  auth: UserInstance;
};

type EventDetails = {
  staffName: string;
  shiftName: string;
  date: string;
  startTime: string;
  endTime: string;
};




const CalendarContainer = ({ schedule, auth }: CalendarContainerProps) => {
  const calendarRef = useRef<FullCalendar>(null);
  const dispatch = useDispatch();
  const isDraggingRef = useRef(false);

  const [events, setEvents] = useState<EventInput[]>([]);
  const [highlightedDates, setHighlightedDates] = useState<string[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [initialDate, setInitialDate] = useState<Date>(
    dayjs(schedule?.scheduleStartDate).toDate()
  );
  const [selectedEvent, setSelectedEvent] = useState<EventDetails | null>(null);
  const [currentMonthYear, setCurrentMonthYear] = useState<string>(
    dayjs(schedule?.scheduleStartDate).format('MMMM YYYY')
  );

  /**
   * Shift ve staff kombinasyonuna göre benzersiz renk üretir
   * Her kombinasyon için tutarlı bir renk döner
   */
  const getEventColor = useMemo(() => {
    const colors = [
      '#3788d8', '#e74c3c', '#2ecc71', '#f39c12', 
      '#9b59b6', '#1abc9c', '#e67e22', '#34495e',
      '#16a085', '#c0392b', '#8e44ad', '#2980b9',
      '#27ae60', '#d35400', '#7f8c8d', '#f1c40f'
    ];
    
    const colorMap = new Map<string, string>();
    
    return (shiftId: string, staffId: string) => {
      const key = `${shiftId}-${staffId}`;
      
      if (colorMap.has(key)) {
        return colorMap.get(key)!;
      }
      
      let hash = 0;
      for (let i = 0; i < key.length; i++) {
        hash = key.charCodeAt(i) + ((hash << 5) - hash);
        hash = hash & hash;
      }
      
      const colorIndex = Math.abs(hash) % colors.length;
      const selectedColor = colors[colorIndex];
      
      colorMap.set(key, selectedColor);
      
      return selectedColor;
    };
  }, []);

  /**
   * Schedule'ın geçerli tarih aralığını hesaplar
   * useMemo ile cache'lenir - her render'da yeniden hesaplanmaz
   */
  const validDatesList = useMemo(() => {
    const dates = [];
    let currentDate = dayjs(schedule.scheduleStartDate);
    
    while (
      currentDate.isBefore(schedule.scheduleEndDate) ||
      currentDate.isSame(schedule.scheduleEndDate)
    ) {
      dates.push(currentDate.format("YYYY-MM-DD"));
      currentDate = currentDate.add(1, "day");
    }

    return dates;
  }, [schedule.scheduleStartDate, schedule.scheduleEndDate]);

  const getPairDates = useMemo((): { colors: Map<string, string>; staffNames: Map<string, string> } => {
    if (!selectedStaffId || !schedule?.staffs) {
      return { colors: new Map<string, string>(), staffNames: new Map<string, string>() };
    }

    const selectedStaff = schedule.staffs.find((s) => s.id === selectedStaffId);
    if (!selectedStaff) {
      return { colors: new Map<string, string>(), staffNames: new Map<string, string>() };
    }

    const pairDateMap = new Map<string, string>();
    const pairStaffMap = new Map<string, string>();

    const addPairDates = (pairStaffId: string, pairStaffName: string, startDateStr: string, endDateStr: string) => {
      const pairColor = getEventColor(selectedStaffId, pairStaffId);
      const startDate = dayjs(startDateStr, "DD.MM.YYYY");
      const endDate = dayjs(endDateStr, "DD.MM.YYYY");

      if (!startDate.isValid() || !endDate.isValid() || startDate.isAfter(endDate)) return;

      let currentDate = startDate;
      let counter = 0;
      while (currentDate.isSameOrBefore(endDate) && counter < 100) {
        const dateKey = currentDate.format("DD-MM-YYYY");
        pairDateMap.set(dateKey, pairColor);
        pairStaffMap.set(dateKey, pairStaffName);
        currentDate = currentDate.add(1, "day");
        counter++;
      }
    };

    // Direct pairs
    selectedStaff.pairList?.forEach((pair: any) => {
      const pairStaff = schedule.staffs?.find((s) => s.id === pair.staffId);
      if (pairStaff) {
        addPairDates(pair.staffId, pairStaff.name, pair.startDate, pair.endDate);
      }
    });

    // Reverse pairs
    schedule.staffs.forEach((staff) => {
      if (staff.id !== selectedStaffId && staff.pairList) {
        staff.pairList.forEach((pair: any) => {
          if (pair.staffId === selectedStaffId) {
            addPairDates(staff.id, staff.name, pair.startDate, pair.endDate);
          }
        });
      }
    });

    return { colors: pairDateMap, staffNames: pairStaffMap };
  }, [selectedStaffId, schedule?.staffs, getEventColor]);


  const getPlugins = () => {
    const plugins = [dayGridPlugin];
    plugins.push(interactionPlugin);
    return plugins;
  };

  const getShiftById = (id: string) => {
    return schedule?.shifts?.find((shift: { id: string }) => id === shift.id);
  };

  const getStaffById = (id: string) => {
    return schedule?.staffs?.find((staff) => staff.id === id);
  };

  const getAssigmentById = (id: string) => {
    return schedule?.assignments?.find((assign) => id === assign.id);
  };

  const getDatesBetween = (startDate: string, endDate: string) => {
    const dates = [];
    const start = dayjs(startDate, "DD.MM.YYYY").toDate();
    const end = dayjs(endDate, "DD.MM.YYYY").toDate();
    const current = new Date(start);

    while (current <= end) {
      dates.push(dayjs(current).format("DD-MM-YYYY"));
      current.setDate(current.getDate() + 1);
    }

    return dates;
  };

  /**
   * Seçili personel için takvim eventlerini oluşturur
   * Assignmentları filtreler ve her biri için event objesi oluşturur
   */
  /**
   * Seçili personel için takvim eventlerini oluşturur
   * Assignmentları filtreler ve her biri için event objesi oluşturur
   */
  const generateStaffBasedCalendar = () => {
    if (!selectedStaffId) return;

    // Seçili personelin atamalarını filtrele
    const filteredAssignments = schedule?.assignments?.filter(
      (assign) => assign.staffId === selectedStaffId
    ) || [];

    // Her assignment için event oluştur - map ile daha temiz
    const works: EventInput[] = filteredAssignments.map((assignment) => {
      const shift = getShiftById(assignment.shiftId);
      const assignmentDate = dayjs.utc(assignment.shiftStart).format("YYYY-MM-DD");
      const isValidDate = validDatesList.includes(assignmentDate);

      return {
        id: assignment.id,
        title: shift?.name || 'Unknown Shift',
        start: assignment.shiftStart,
        end: assignment.shiftEnd,
        // Shift ve staff kombinasyonuna göre benzersiz renk
        backgroundColor: getEventColor(assignment.shiftId, assignment.staffId),
        borderColor: getEventColor(assignment.shiftId, assignment.staffId),
        className: `event ${
          getAssigmentById(assignment.id)?.isUpdated ? "highlight" : ""
        } ${!isValidDate ? "invalid-date" : ""}`,
        extendedProps: {
          staffId: assignment.staffId,
          shiftId: assignment.shiftId,
          staffName: getStaffById(assignment.staffId)?.name,
          shiftName: shift?.name,
          shiftStart: assignment.shiftStart,
          shiftEnd: assignment.shiftEnd,
        }
      };
    });

    // Personelin izin günlerini hesapla
    const offDays = schedule?.staffs?.find(
      (staff) => staff.id === selectedStaffId
    )?.offDays;
    
    const dates = getDatesBetween(
      dayjs(schedule.scheduleStartDate).format("DD.MM.YYYY"),
      dayjs(schedule.scheduleEndDate).format("DD.MM.YYYY")
    );
    
    // İzin günlerini highlight edilecek tarihler olarak işaretle
    const highlightedDates: string[] = dates.filter((date) => {
      const transformedDate = dayjs(date, "DD-MM-YYYY").format("DD.MM.YYYY");
      return offDays?.includes(transformedDate);
    });

    setHighlightedDates(highlightedDates);
    setEvents(works);
  };

  useEffect(() => {
    if (schedule?.staffs?.[0]?.id && !selectedStaffId) {
      setSelectedStaffId(schedule.staffs[0].id);
    }
  }, [schedule?.staffs]);

  useEffect(() => {
    if (selectedStaffId && !isDraggingRef.current) {
      generateStaffBasedCalendar();
    }
  }, [selectedStaffId, schedule.assignments]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedEvent) {
        setSelectedEvent(null);
      }
    };
    
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [selectedEvent]);

  /**
   * Event'e tıklandığında detay modal'ını aç
   */
  const handleEventClick = (clickInfo: any) => {
    setSelectedEvent({
      staffName: clickInfo.event.extendedProps.staffName,
      shiftName: clickInfo.event.extendedProps.shiftName,
      date: dayjs(clickInfo.event.start).format('DD MMMM YYYY'),
      startTime: dayjs(clickInfo.event.extendedProps.shiftStart).format('HH:mm'),
      endTime: dayjs(clickInfo.event.extendedProps.shiftEnd).format('HH:mm'),
    });
  };

  /**
   * Event sürüklenip bırakıldığında Redux state'i güncelle
   */
  const handleEventDrop = (dropInfo: EventDropArg) => {
    const assignment = schedule.assignments.find((a) => a.id === dropInfo.event.id);
    if (!assignment) return;

    const shift = getShiftById(assignment.shiftId);
    if (!shift) return;

    const newDate = dayjs(dropInfo.event.start);
    const [startHour, startMinute] = shift.shiftStart.split(':');
    const [endHour, endMinute] = shift.shiftEnd.split(':');

    const newStart = newDate.hour(parseInt(startHour)).minute(parseInt(startMinute)).toISOString();
    const newEnd = newDate.hour(parseInt(endHour)).minute(parseInt(endMinute)).toISOString();

    // Block calendar regeneration during drag operation
    isDraggingRef.current = true;

    // Redux state güncelle (persistence için)
    dispatch(updateAssignment({
      assignmentId: dropInfo.event.id,
      newStart,
      newEnd,
    }) as any);

    // Allow calendar updates again after a short delay
    setTimeout(() => {
      isDraggingRef.current = false;
    }, 100);
  };

 /**
   * Event içeriğini custom render eder
   * Modern card-like görünüm ile event bilgilerini gösterir
   */
  const RenderEventContent = ({ eventInfo }: any) => {
    const eventColor = eventInfo.event.backgroundColor || eventInfo.event.color;
    const shift = eventInfo.event.extendedProps;
    
    return (
      <div 
        className="custom-event-content"
        style={{
          backgroundColor: eventColor,
        }}
      >
        <div className="event-title">{eventInfo.event.title}</div>
        {shift.shiftStart && shift.shiftEnd && (
          <div className="event-time">
            {dayjs(shift.shiftStart).format('HH:mm')} - {dayjs(shift.shiftEnd).format('HH:mm')}
          </div>
        )}
      </div>
    );
  };

  // const staffList = useMemo(() => {
  //   return schedule?.staffs?.map((staff: any) => (
  //     <div
  //       key={staff.id}
  //       onClick={() => setSelectedStaffId(staff.id)}
  //       className={`staff ${staff.id === selectedStaffId ? "active" : ""}`}
  //     >
  //       <svg
  //         xmlns="http://www.w3.org/2000/svg"
  //         height="20px"
  //         viewBox="0 -960 960 960"
  //         width="20px"
  //       >
  //         <path d="M480-480q-66 0-113-47t-47-113q0-66 47-113t113-47q66 0 113 47t47 113q0 66-47 113t-113 47ZM160-160v-112q0-34 17-62.5t47-43.5q60-30 124.5-46T480-440q67 0 131.5 16T736-378q30 15 47 43.5t17 62.5v112H160Zm320-400q33 0 56.5-23.5T560-640q0-33-23.5-56.5T480-720q-33 0-56.5 23.5T400-640q0 33 23.5 56.5T480-560Zm160 228v92h80v-32q0-11-5-20t-15-14q-14-8-29.5-14.5T640-332Zm-240-21v53h160v-53q-20-4-40-5.5t-40-1.5q-20 0-40 1.5t-40 5.5ZM240-240h80v-92q-15 5-30.5 11.5T260-306q-10 5-15 14t-5 20v32Zm400 0H320h320ZM480-640Z" />
  //       </svg>
  //       <span>{staff.name}</span>
  //     </div>
  //   ));
  // }, [schedule?.staffs, selectedStaffId]);

  return (
    <div className="calendar-section">
      <div className="calendar-header">
        <div className="header-left">
          <h3>Schedule Calendar</h3>
          <div className="current-month-year">{currentMonthYear}</div>
        </div>
        <div className="staff-dropdown">
          <label htmlFor="staff-select">Select Staff:</label>
          <select 
            id="staff-select"
            value={selectedStaffId || ''} 
            onChange={(e) => setSelectedStaffId(e.target.value)}
            className="staff-select"
          >
            {schedule?.staffs?.map((staff) => (
              <option key={staff.id} value={staff.id}>
                {staff.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="calendar-wrapper">
        <FullCalendar
          ref={calendarRef}
          locale={auth.language}
          plugins={getPlugins()}
          contentHeight={400}
          handleWindowResize={true}
          selectable={true}
          editable={true}
          eventOverlap={true}
          eventDurationEditable={false}
          initialView="dayGridMonth"
          initialDate={initialDate}
          events={events}
          firstDay={1}
          dayMaxEventRows={4}
          fixedWeekCount={true}
          showNonCurrentDates={true}
          headerToolbar={{
            left: '',
            center: 'prev,today,next',
            right: ''
          }}
          titleFormat={{ year: 'numeric', month: 'long' }}
          eventClick={handleEventClick}
          eventDrop={handleEventDrop}
          eventContent={(eventInfo: any) => (
            <RenderEventContent eventInfo={eventInfo} />
          )}
          datesSet={(info: any) => {
            const prevButton = document.querySelector(
              ".fc-prev-button"
            ) as HTMLButtonElement;
            const nextButton = document.querySelector(
              ".fc-next-button"
            ) as HTMLButtonElement;

            // Update month/year display
            const currentDate = calendarRef?.current?.getApi().getDate();
            if (currentDate) {
              setCurrentMonthYear(dayjs(currentDate).format('MMMM YYYY'));
            }

            if (
              calendarRef?.current?.getApi().getDate() &&
              !dayjs(schedule?.scheduleStartDate).isSame(
                calendarRef?.current?.getApi().getDate()
              )
            )
              setInitialDate(calendarRef?.current?.getApi().getDate());

            const startDiff = dayjs(info.start)
              .utc()
              .diff(
                dayjs(schedule.scheduleStartDate).subtract(1, "day").utc(),
                "days"
              );
            const endDiff = dayjs(dayjs(schedule.scheduleEndDate)).diff(
              info.end,
              "days"
            );
            if (startDiff < 0 && startDiff > -35) prevButton.disabled = true;
            else prevButton.disabled = false;

            if (endDiff < 0 && endDiff > -32) nextButton.disabled = true;
            else nextButton.disabled = false;
          }}
          dayCellDidMount={({ date, el }) => {
            const dateStr = dayjs(date).format("YYYY-MM-DD");
            const dateDDMMYYYY = dayjs(date).format("DD-MM-YYYY");
            
            // Bu gün geçerli tarih aralığında mı?
            const found = validDatesList.includes(dateStr);
            // Bu gün izin günü mü?
            const isHighlighted = highlightedDates.includes(dateDDMMYYYY);
            // Bu gün pair günü mü? Varsa rengi ve pair staff'ı ne?
            const pairColor = getPairDates.colors.get(dateDDMMYYYY);
            const pairStaffName = getPairDates.staffNames.get(dateDDMMYYYY);

            // Add pair info at the top of day cell if exists
            if (pairColor && pairStaffName) {
              const dayTop = el.querySelector('.fc-daygrid-day-top');
              if (dayTop) {
                const pairDiv = document.createElement('div');
                pairDiv.className = 'pair-info-top';
                pairDiv.style.backgroundColor = pairColor;
                pairDiv.innerHTML = `<span class="pair-icon">👥</span><span class="pair-name">${pairStaffName}</span>`;
                pairDiv.title = `Pair: ${pairStaffName}`;
                dayTop.appendChild(pairDiv);
              }
            }
            
            // Add classes for disabled/highlighted dates
            if (!found) {
              el.classList.add('date-range-disabled');
            }
            if (isHighlighted) {
              el.classList.add('highlighted-date-orange');
            }
          }}
        />
      </div>

      {selectedEvent && (
        <div className="event-modal-overlay" onClick={() => setSelectedEvent(null)}>
          <div className="event-modal" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelectedEvent(null)}>×</button>
            <h3>Event Details</h3>
            <div className="event-details">
              <p><strong>Staff:</strong> {selectedEvent.staffName}</p>
              <p><strong>Shift:</strong> {selectedEvent.shiftName}</p>
              <p><strong>Date:</strong> {selectedEvent.date}</p>
              <p><strong>Start:</strong> {selectedEvent.startTime}</p>
              <p><strong>End:</strong> {selectedEvent.endTime}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CalendarContainer;