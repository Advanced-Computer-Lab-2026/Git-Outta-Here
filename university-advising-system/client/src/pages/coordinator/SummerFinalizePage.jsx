import React, { useEffect, useMemo, useState } from 'react';
    import api from '../../services/api';
    import { courseService } from '../../services/courseService';
    import '../../pages/administrator/adminCourses.css';
    import './summerFinalize.css';

    const getData = (response) =>
    response?.data?.data ?? response?.data ?? response ?? {};

    const getList = (response, key) => {
    const data = getData(response);

    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.[key])) return data[key];
    if (Array.isArray(data?.users)) return data.users;
    if (Array.isArray(data?.courses)) return data.courses;
    if (Array.isArray(data?.offerings)) return data.offerings;

    return [];
    };

    const getCourseId = (course) =>
    String(
        course?.courseId?._id ||
        course?.courseId ||
        course?._id ||
        course?.id ||
        ''
    );

    const getRecommendedSemesters = (course) => {
    if (!course) return [];

    const values = [
        ...(Array.isArray(course.recommendedSemester)
        ? course.recommendedSemester
        : course.recommendedSemester != null
            ? [course.recommendedSemester]
            : []),
        ...(Array.isArray(course.recommendedSemesters)
        ? course.recommendedSemesters
        : course.recommendedSemesters != null
            ? [course.recommendedSemesters]
            : []),
    ];

    return [...new Set(values.map(Number))]
        .filter((semester) =>
        Number.isInteger(semester) && semester >= 1 && semester <= 10
        )
        .sort((a, b) => a - b);
    };


    const instructors = [
    'Albus Dumbledore',
    'Minerva McGonagall',
    'Mina Abdelmassih',
    'Mariam Fahmy',
    'Kirollos Emad',
    'Youssef El-Sherbiny',
    'Nourhan Ahmed',
    'Severus Snape',
    'Dimitri Blaiddyd',
    'Hadwa Hassan',
    'Filius Flitwick',
    ];

    const initialSlot = {
    type: 'lecture',
    groupNumber: 1,
    day: 'Sunday',
    startTime: '09:00',
    endTime: '11:00',
    room: '',
    maxCapacity: 30,
    };

    const initialForm = {
    courseId: '',
    minEnrollment: 10,
    price: 0,
    registrationDeadline: '',
    instructor: '',
    major: '',
    semester: '',
    slots: [{ ...initialSlot }],
    };

    function PageDropdown({
    value,
    onChange,
    options,
    placeholder,
    disabled = false,
    }) {
    const [open, setOpen] = useState(false);

    const selected = options.find(
        (option) => String(option.value) === String(value)
    );

    return (
        <div className="summer-dropdown">
        <button
            type="button"
            className={`summer-dropdown__trigger ${open ? 'open' : ''}`}
            disabled={disabled}
            onClick={() => setOpen((previous) => !previous)}
            aria-expanded={open}
        >
            <span>{selected?.label || placeholder}</span>
            <span className="summer-dropdown__arrow">⌄</span>
        </button>

        {open && !disabled && (
            <div className="summer-dropdown__menu" role="listbox">
            {options.map((option) => (
                <button
                type="button"
                key={option.value}
                className={`summer-dropdown__option ${
                    String(value) === String(option.value) ? 'selected' : ''
                }`}
                onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                }}
                >
                {option.label}
                </button>
            ))}
            </div>
        )}
        </div>
    );
    }

    export default function SummerFinalizePage() {
    const [rounds, setRounds] = useState([]);
    const [selectedRound, setSelectedRound] = useState('');
    const [results, setResults] = useState(null);
    const [courses, setCourses] = useState([]);
    const [step, setStep] = useState(0);

    const [form, setForm] = useState(initialForm);
    const [termOfferings, setTermOfferings] = useState([]);
    const [summary, setSummary] = useState(null);

    const [editingOffering, setEditingOffering] = useState(null);

    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
const [confirmOpen, setConfirmOpen] = useState(false);
const [actionConfirmation, setActionConfirmation] = useState(null);

    useEffect(() => {
        loadInitialData();
    }, []);

       const loadTermOfferings = async (term, roundId) => { // <-- add roundId here
        if (!term) {
        setTermOfferings([]);
        return [];
        }

        const url = `/summer/offerings/term/${encodeURIComponent(term)}${roundId ? `?roundId=${roundId}` : ''}`;
        const response = await api.get(url);
        const offerings = getList(response, 'offerings');

        setTermOfferings(offerings);

        return offerings;
    };

    const loadInitialData = async () => {
        setLoading(true);
        setError('');

        try {
        const [roundsResponse, coursesResponse] = await Promise.all([
            api.get('/summer/voting/rounds'),
            courseService.getAll({ includeInactive: true }).catch(() => []),
        ]);

        const roundsList = getList(roundsResponse, 'rounds');
        const coursesList = getList(coursesResponse, 'courses');

        setRounds(roundsList);
        setCourses(coursesList);

        if (roundsList.length > 0) {
            await loadResults(roundsList[0]._id);
        }
        } catch (err) {
        setError(
            err.response?.data?.message ||
            'Could not load summer finalization data.'
        );
        } finally {
        setLoading(false);
        }
    };

    const loadResults = async (roundId) => {
        if (!roundId) return;

        setLoading(true);
        setError('');
        setMessage('');
        setResults(null);
        setTermOfferings([]);
        setSummary(null);
        setConfirmOpen(false);
        setEditingOffering(null);
        setStep(0);
        setForm({
        ...initialForm,
        slots: [{ ...initialSlot }],
        });

        try {
        const response = await api.get(
            `/summer/voting/${roundId}/results`
        );

        const resultsData = getData(response);

        setResults(resultsData);
        setSelectedRound(roundId);

               try {
            await loadTermOfferings(resultsData.term, roundId); // <-- pass roundId
        } catch (offeringsError) {
            console.error(
            'SUMMER OFFERINGS REQUEST FAILED:',
            offeringsError.response?.status,
            offeringsError.response?.data || offeringsError.message
            );

            setTermOfferings([]);

            setError(
            offeringsError.response?.data?.message ||
            `Could not load existing offerings (${offeringsError.response?.status || 'network error'}).`
            );
        }
        } catch (err) {
        console.error('LOAD SUMMER RESULTS FAILED:', {
            status: err.response?.status,
            response: err.response?.data,
            url: err.config?.url,
            method: err.config?.method,
        });

        setError(
            err.response?.data?.message ||
            err.response?.data?.error ||
            'Could not load summer voting results.'
        );
        } finally {
        setLoading(false);
        }
    };

    // Exclude every course that already has an offering in this term.
    const existingCourseIds = useMemo(
        () =>
        new Set(
            termOfferings.map((offering) =>
            String(
                offering.course?._id ||
                offering.course ||
                ''
            )
            )
        ),
        [termOfferings]
    );

    const eligibleCourses = useMemo(
        () =>
        (results?.results || []).filter(
            (course) =>
            course.isEligible &&
            !existingCourseIds.has(getCourseId(course))
        ),
        [results, existingCourseIds]
    );

const handlePublishOffering = (offeringId) => {
    setActionConfirmation({
        type: 'publish',
        offeringId,
        title: 'Publish Summer offering?',
        message: 'Students will be able to view and register for this offering once it is published.',
        secondary: 'Make sure the offering details, schedule, price, and registration deadline are correct.',
        confirmText: 'Publish Offering',
    });
};

const confirmPublishOffering = async (offeringId) => {
    setActionConfirmation(null);
    setLoading(true);
    setError('');
    setMessage('');
    setSummary(null);

    try {
        await api.post(`/summer/offerings/${offeringId}/publish`);

        await loadTermOfferings(results.term, selectedRound);

        setMessage(
            'Summer offering published successfully. Students can now register.'
        );
    } catch (err) {
        setError(
            err.response?.data?.message ||
            'Could not publish Summer offering.'
        );
    } finally {
        setLoading(false);
    }
};
   // Saved drafts that still need to be published.
const draftOfferings = useMemo(
    () =>
        termOfferings.filter(
            (offering) => offering.publicationStatus === 'draft'
        ),
    [termOfferings]
);

// Offerings already published and visible to students.
const publishedOfferings = useMemo(
    () =>
        termOfferings.filter(
            (offering) => offering.publicationStatus === 'published'
        ),
    [termOfferings]
);
// Offerings cancelled after failing minimum enrollment.
// Published offerings that have passed their deadline
// and have not yet been evaluated.
const duePublishedOfferings = publishedOfferings.filter((offering) => {
    if (
        !offering.registrationDeadline ||
        offering.evaluationStatus === 'completed'
    ) {
        return false;
    }

    const deadline = new Date(offering.registrationDeadline);

    return (
        !Number.isNaN(deadline.getTime()) &&
        deadline <= new Date()
    );
});

// Offerings cancelled during or after finalization.
const cancelledOfferings = termOfferings.filter(
    (offering) => offering.publicationStatus === 'cancelled'
);
    // During editing, the course is already an existing offering,
    // so it is not included in eligibleCourses.
    const selectedCourse = useMemo(() => {
        if (!form.courseId) return null;

        const courseFromCatalog = courses.find(
        (course) =>
            String(course._id || course.id) === String(form.courseId)
        );

        if (courseFromCatalog) return courseFromCatalog;

        const votingCourse = (results?.results || []).find(
        (course) => getCourseId(course) === String(form.courseId)
        );

        if (votingCourse) return votingCourse;

        if (
        editingOffering?.course &&
        String(editingOffering.course._id) === String(form.courseId)
        ) {
        return editingOffering.course;
        }

        return null;
    }, [courses, results, form.courseId, editingOffering]);

   const courseMajorType = String(
    selectedCourse?.major || ''
).toUpperCase();

const courseMajors = useMemo(() => {
    // If we are editing a draft, force BOTH options (CS & DMET) 
    // because the DB has both majors saved.
    if (editingOffering) {
        return ['CS', 'DMET'];
    }

    // If we are creating a new offering, use the course's major
    if (courseMajorType === 'BOTH') return ['CS', 'DMET'];
    if (courseMajorType === 'CS' || courseMajorType === 'DMET') return [courseMajorType];

    return [];
}, [courseMajorType, editingOffering]);
    const courseSemesters = useMemo(
        () => getRecommendedSemesters(selectedCourse),
        [selectedCourse]
    );

    const updateForm = (field, value) => {
        setForm((previous) => ({
        ...previous,
        [field]: value,
        }));
    };

    const handleCourseChange = (courseId) => {
        const course = courses.find(
        (item) => String(item._id || item.id) === String(courseId)
        ) || eligibleCourses.find(
        (item) => getCourseId(item) === String(courseId)
        );

        const major = String(course?.major || '').toUpperCase();

        const majors = major === 'BOTH'
        ? ['CS', 'DMET']
        : major === 'CS' || major === 'DMET'
            ? [major]
            : [];

        const semesters = getRecommendedSemesters(course);

        setForm((previous) => ({
        ...previous,
        courseId,
        instructor: '',
        major: majors[0] || '',
        semester: semesters.length === 1 ? String(semesters[0]) : '',
        }));
    };

    const updateSlot = (index, field, value) => {
        setForm((previous) => ({
        ...previous,
        slots: previous.slots.map((slot, slotIndex) =>
            slotIndex === index
            ? { ...slot, [field]: value }
            : slot
        ),
        }));
    };

    const addSlot = () => {
        setForm((previous) => ({
        ...previous,
        slots: [
            ...previous.slots,
            {
            ...initialSlot,
            groupNumber: previous.slots.length + 1,
            },
        ],
        }));
    };

    const removeSlot = (index) => {
        setForm((previous) => ({
        ...previous,
        slots: previous.slots
            .filter((_, slotIndex) => slotIndex !== index)
            .map((slot, slotIndex) => ({
            ...slot,
            groupNumber: slotIndex + 1,
            })),
        }));
    };

    const handleEditOffering = (offering) => {
        setError('');
        setMessage('');
        setSummary(null);

        const eligibleGroups = offering.eligibleGroups || [];

        const majors = [
        ...new Set(
            eligibleGroups.map((group) =>
            String(group.major || '').toUpperCase()
            )
        ),
        ];

              const semesters = [
        ...new Set(
            eligibleGroups.map((group) => Number(group.semester))
        ),
        ];

        // If the draft has multiple semesters, pick the first one and let the Coordinator change it.
        // (We can't display two semesters in a single dropdown anyway).
        // We'll also mark this offering so the user knows to check the semester field.
        if (semesters.length > 1) {
            setMessage(
                'This draft has different semesters for its eligible majors. It was loaded using the first semester, but you must verify it before saving.'
            );
        }
        const deadline = offering.registrationDeadline
        ? new Date(offering.registrationDeadline)
        : null;

        const registrationDeadline = deadline && !Number.isNaN(deadline.getTime())
        ? `${deadline.getFullYear()}-${String(deadline.getMonth() + 1).padStart(2, '0')}-${String(deadline.getDate()).padStart(2, '0')}`
        : '';

        const offeringSlots = Array.isArray(offering.slots)
        ? offering.slots
        : [];

        const mappedSlots = offeringSlots.map((slot) => ({
        type: slot.type || 'lecture',
        groupNumber: slot.groupNumber || 1,
        day: slot.day || 'Sunday',
        startTime: slot.startTime || '09:00',
        endTime: slot.endTime || '11:00',
        room: slot.room || '',
        maxCapacity: slot.maxCapacity || 30,
        }));

        const firstInstructor =
        offering.instructors?.[0] ||
        offeringSlots.find((slot) => slot.instructor)?.instructor ||
        '';

        setEditingOffering(offering);

        setForm({
        courseId: String(
            offering.course?._id ||
            offering.course ||
            ''
        ),
        minEnrollment: offering.minEnrollment ?? 10,
        price: offering.price ?? 0,
        registrationDeadline,
        instructor: firstInstructor,
        major: majors.length > 1
            ? 'BOTH'
            : majors[0] || '',
        semester: semesters.length > 0
            ? String(semesters[0])
            : '',
        slots: mappedSlots.length > 0
            ? mappedSlots
            : [{ ...initialSlot }],
        });

        setStep(1);
    };

    const cancelEditing = () => {
        setEditingOffering(null);
        setForm({
        ...initialForm,
        slots: [{ ...initialSlot }],
        });
        setError('');
        setMessage('');
    };

    const handleCreateOffering = async (event) => {
        event.preventDefault();
        setError('');
        setMessage('');

        if (!selectedCourse) {
        setError('Please select a qualified course.');
        return;
        }

        if (!form.instructor.trim()) {
        setError('Please select an instructor.');
        return;
        }

    // If editing an existing offering, allow any of these (the DB might already have both).
// If creating new, restrict to the course's valid majors.
const validMajors = editingOffering
    ? ['CS', 'DMET', 'BOTH']
    : (courseMajorType === 'BOTH' ? ['CS', 'DMET', 'BOTH'] : courseMajors);

if (!form.major || !validMajors.includes(form.major)) {
    setError('Please select an eligible major for this course.');
    return;
}

        if (
        !form.semester ||
        !courseSemesters.includes(Number(form.semester))
        ) {
        setError('Please select a recommended semester for this course.');
        return;
        }

        const minEnrollment = Number(form.minEnrollment);
        const price = Number(form.price);

        if (!Number.isInteger(minEnrollment) || minEnrollment < 1) {
        setError(
            'Minimum enrollment must be a whole number greater than zero.'
        );
        return;
        }

        if (!Number.isFinite(price) || price < 0) {
        setError('Price must be zero or greater.');
        return;
        }

        if (!form.slots.length) {
        setError('Add at least one course slot.');
        return;
        }

        let totalCapacity = 0;
        const usedGroups = new Set();

        for (let index = 0; index < form.slots.length; index += 1) {
        const slot = form.slots[index];
        const groupNumber = Number(slot.groupNumber);
        const maxCapacity = Number(slot.maxCapacity);

        if (!Number.isInteger(groupNumber) || groupNumber < 1) {
            setError(
            `Slot ${index + 1}: group number must be a positive whole number.`
            );
            return;
        }

        if (usedGroups.has(groupNumber)) {
            setError(`Group number ${groupNumber} is used more than once.`);
            return;
        }

        usedGroups.add(groupNumber);

        if (!Number.isInteger(maxCapacity) || maxCapacity < 1) {
            setError(
            `Slot ${index + 1}: maximum capacity must be a positive whole number.`
            );
            return;
        }

        if (!slot.room.trim()) {
            setError(`Slot ${index + 1}: please enter a room.`);
            return;
        }

        if (
            !slot.startTime ||
            !slot.endTime ||
            slot.startTime >= slot.endTime
        ) {
            setError(
            `Slot ${index + 1}: end time must be later than start time.`
            );
            return;
        }

        totalCapacity += maxCapacity;
        }

        if (minEnrollment > totalCapacity) {
        setError(
            'Minimum enrollment cannot exceed the combined capacity of all slots.'
        );
        return;
        }

       if (!form.registrationDeadline) {
    setError('Please select a registration deadline.');
    return;
}

const registrationDeadline = new Date(
    `${form.registrationDeadline}T23:59:59`
);

if (Number.isNaN(registrationDeadline.getTime())) {
    setError('Please enter a valid registration deadline.');
    return;
}

if (registrationDeadline <= new Date()) {
    setError('The registration deadline must be in the future.');
    return;
}

        setLoading(true);

        try {
        const instructor = form.instructor.trim();

        const eligibleGroups = (
            form.major === 'BOTH' ? ['CS', 'DMET'] : [form.major]
        ).map((major) => ({
            major,
            semester: Number(form.semester),
        }));

      const payload = {
    roundId: selectedRound,
    courseId: form.courseId,
    term: results.term,
    minEnrollment,
    price,
    registrationDeadline: registrationDeadline.toISOString(),
    instructors: [instructor],
    eligibleGroups,
    slots: form.slots.map((slot) => ({
        ...slot,
        instructor,
        room: slot.room.trim(),
        groupNumber: Number(slot.groupNumber),
        maxCapacity: Number(slot.maxCapacity),
    })),
};

        if (editingOffering) {
            await api.patch(
            `/summer/offerings/${editingOffering._id}`,
            payload
            );
        } else {
            await api.post('/summer/offerings/publish', payload);
        }

               await loadTermOfferings(results.term, results.roundId); // <-- pass roundId

        const courseName =
            selectedCourse.courseCode ||
            selectedCourse.courseName ||
            'Course';

       setMessage(
    editingOffering
    ? `${courseName} offering updated successfully.`
    : `${courseName} offering created successfully.`
);

setSummary(null); // <-- reset so finalize is usable again
setEditingOffering(null);

        setForm({
            ...initialForm,
            slots: [{ ...initialSlot }],
        });

        setStep(2);
        } catch (err) {
        console.error('SAVE OFFERING FAILED:', {
            status: err.response?.status,
            response: err.response?.data,
            url: err.config?.url,
            method: err.config?.method,
            offeringId: editingOffering?._id,
        });

        setError(
            err.response?.data?.message ||
            err.response?.data?.error ||
            `Could not ${editingOffering ? 'update' : 'create'} the offering.`
        );
        } finally {
        setLoading(false);
        }
    };

    const handleStepChange = (nextStep) => {
        if (nextStep <= step) {
        setStep(nextStep);
        setError('');
        return;
        }

        if (
        nextStep === 1 &&
        eligibleCourses.length === 0 &&
        !editingOffering
        ) {
        setError(
            'There are no qualified courses available to create new offerings.'
        );
        return;
        }

   if (
    nextStep === 2 &&
    draftOfferings.length === 0 &&
    publishedOfferings.length === 0 &&
    cancelledOfferings.length === 0
) {
    return;
}

        setError('');
        setStep(nextStep);
    };

const openFinalizeConfirmation = () => {
    if (duePublishedOfferings.length === 0) {
        setError(
            'There are no published offerings whose registration deadlines have passed.'
        );
        return;
    }

    setError('');
    setConfirmOpen(true);
};
    const handleFinalize = async () => {
        setConfirmOpen(false);
        setLoading(true);
        setError('');
        setMessage('');

        try {
        const response = await api.post('/summer/finalize', {
            term: results.term,
        });

        setSummary(getData(response));
        setMessage('Summer offerings finalization was processed.');

             try {
    await loadTermOfferings(results.term, selectedRound);
} catch (refreshError) {
    setError(
        'Finalization was processed, but the updated offerings could not be reloaded.'
    );
}
        } catch (err) {
        setError(
            err.response?.data?.message ||
            'Finalization failed.'
        );
        } finally {
        setLoading(false);
        }
    };
  const handleCancelOffering = (offeringId) => {
    setActionConfirmation({
        type: 'cancel',
        offeringId,
        title: 'Cancel Summer offering?',
        message: 'Are you sure you want to cancel this Summer offering?',
        secondary: 'Paid students will receive wallet refunds. This action cannot be undone.',
        confirmText: 'Cancel Offering',
    });
};

const confirmCancelOffering = async (offeringId) => {
    setActionConfirmation(null);
    setLoading(true);
    setError('');
    setMessage('');

    try {
        await api.post(`/summer/offerings/${offeringId}/cancel`);

        setMessage('Summer offering cancelled and refund processing completed.');

        if (results?.term && selectedRound) {
            await loadTermOfferings(results.term, selectedRound);
        }
    } catch (err) {
        console.error('Failed to cancel Summer offering:', err);

        setError(
            err.response?.data?.message ||
            'Failed to cancel Summer offering.'
        );
    } finally {
        setLoading(false);
    }
};

    const steps = ['Voting Results', 'Create Offerings', 'Finalize'];

    const courseOptions = editingOffering
        ? [{
            value: form.courseId,
            label: `${selectedCourse?.courseCode || 'Course'} — ${selectedCourse?.courseName || ''}`,
        }]
        : eligibleCourses.map((course) => ({
            value: getCourseId(course),
            label: `${course.courseCode} — ${course.courseName}`,
        }));

    const instructorOptions = instructors.map((instructor) => ({
        value: instructor,
        label: instructor,
    }));

    const semesterOptions = courseSemesters.map((semester) => ({
        value: String(semester),
        label: `Semester ${semester}`,
    }));

    const dayOptions = [
        'Saturday',
        'Sunday',
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
    ].map((day) => ({
        value: day,
        label: day,
    }));

    const slotTypeOptions = [
        { value: 'lecture', label: 'Lecture' },
        { value: 'tutorial', label: 'Tutorial' },
        { value: 'lab', label: 'Lab' },
    ];

          return (
        <main className="summer-finalize">
        <div className="summer-finalize__card">

            {/* GRACEFUL EXIT */}
            {rounds.length === 0 || (!results && !loading) ? (
                <div className="student-summer__empty">
                    <strong>
                        {rounds.length === 0 ? 'No Voting Rounds Found' : 'Voting In Progress'}
                    </strong>
                    <p>
                        {rounds.length === 0 
                            ? 'There are currently no Summer voting rounds available. Please ask an Administrator to launch a voting round before finalizing offerings.'
                            : 'The voting results for this round are not available yet. You can finalize offerings once the voting deadline has passed.'}
                    </p>
                </div>
            ) : (
                <>
                    <header className="summer-finalize__header">
                    <p>Review results, create offerings, and finalize the term.</p>

                    <div className="summer-round-picker">
                        <span className="summer-round-picker__label">
                        Voting round
                        </span>

                        {rounds.length === 1 ? (
                        <strong className="summer-round-picker__current">
                            {results?.term || rounds[0].term}
                        </strong>
                        ) : (
                        <PageDropdown
                            value={selectedRound}
                            onChange={loadResults}
                            placeholder="Select voting round"
                            disabled={loading}
                            options={rounds.map((round) => ({
                            value: round._id,
                            label: round.term,
                            }))}
                        />
                        )}
                    </div>
                    </header>

                    <nav className="summer-steps" aria-label="Finalization steps">
                    {steps.map((label, index) => (
                        <button
                        key={label}
                        type="button"
                        className={`summer-steps__tab ${
                            step === index ? 'active' : ''
                        } ${step > index ? 'completed' : ''}`}
                        onClick={() => handleStepChange(index)}
                        disabled={!results || loading || index > step}
                        >
                        <span className="summer-steps__number">
                            {step > index ? '✓' : index + 1}
                        </span>
                        <span>{label}</span>
                        </button>
                    ))}
                    </nav>

                    <div className="summer-finalize__body">
                    {error && (
                        <p className="summer-finalize__message error" role="alert">
                        {error}
                        </p>
                    )}

                    {message && (
                        <p className="summer-finalize__message success" role="status">
                        {message}
                        </p>
                    )}

                    {loading && (
                        <p className="summer-finalize__loading">
                        Loading...
                        </p>
                    )}

                    {!loading && !results && (
                        <div className="summer-finalize__empty">
                        <strong>No voting results selected</strong>
                        <p>Select a voting round above to get started.</p>
                        </div>
                    )}

                    {!loading && results && step === 0 && (
                        <section className="summer-finalize__content">
                        <div className="summer-finalize__metrics">
                            <div className="summer-finalize__metric">
                            <strong>{results.totalVoters ?? 0}</strong>
                            <span>students voted</span>
                            </div>

                            <div className="summer-finalize__metric">
                            <strong>{results.minVotes ?? 0}</strong>
                            <span>votes needed to qualify</span>
                            </div>

                            <div className="summer-finalize__metric">
                            <strong>{eligibleCourses.length}</strong>
                            <span>qualified courses available</span>
                            </div>
                        </div>

                        <div className="summer-finalize__table-wrap">
                            <table className="summer-finalize__table">
                            <thead>
                                <tr>
                                <th>Course</th>
                                <th>Credit Hours</th>
                                <th>Votes</th>
                                <th>Result</th>
                                </tr>
                            </thead>

                            <tbody>
                                {(results.results || []).map((course) => (
                                <tr key={getCourseId(course)}>
                                    <td>
                                    <strong>{course.courseCode}</strong>
                                    <span className="summer-finalize__course-name">
                                        {course.courseName}
                                    </span>
                                    </td>

                                    <td>{course.creditHours}</td>
                                    <td>{course.votes}</td>

                                    <td>
                                    <span
                                        className={`summer-status ${
                                        course.isEligible ? 'eligible' : 'ineligible'
                                        }`}
                                    >
                                       {course.isEligible
    ? 'Qualified'
    : 'Ineligible to Offer'}
                                    </span>
                                    </td>
                                </tr>
                                ))}
                            </tbody>
                            </table>
                        </div>

                        <div className="summer-finalize__actions">
                            <button
                            type="button"
                            className="btn btn--primary"
                            onClick={() => handleStepChange(1)}
                            disabled={eligibleCourses.length === 0}
                            >
                            Continue to offerings →
                            </button>

                      {(
    draftOfferings.length > 0 ||
    publishedOfferings.length > 0 ||
    cancelledOfferings.length > 0
) && (
    <button
        type="button"
        className="btn btn--secondary"
        onClick={() => handleStepChange(2)}
    >
        Review Summer offerings →
    </button>
)}
                        
                        </div>
                        </section>
                    )}

                    {!loading && results && step === 1 && (
                        <section className="summer-finalize__content">
                        <div className="summer-finalize__created">
                            <strong>{draftOfferings.length}</strong>
                            <span>
                            {draftOfferings.length === 1
                                ? 'draft offering ready for review'
                                : 'draft offerings ready for review'}
                            </span>
                        </div>

                        {eligibleCourses.length === 0 && !editingOffering ? (
                            <div className="summer-finalize__empty">
                           
                            <p>
                                All qualified courses already have an offering for this term.
                                You can review the existing drafts in the Finalize tab.
                            </p>

                            {draftOfferings.length > 0 && (
                                <button
                                type="button"
                                className="btn btn--primary"
                                onClick={() => handleStepChange(2)}
                                >
                                View drafts →
                                </button>
                            )}
                            </div>
                        ) : (
                            <form onSubmit={handleCreateOffering}>

                            <div className="summer-form-section">
                                <div className="summer-form-grid">
                                <label>
                                    Course
                                    <PageDropdown
                                    value={form.courseId}
                                    onChange={handleCourseChange}
                                    placeholder="Choose a qualified course"
                                    disabled={loading || Boolean(editingOffering)}
                                    options={courseOptions}
                                    />
                                </label>

                                <label>
                                    Instructor
                                    <PageDropdown
                                    value={form.instructor}
                                    onChange={(value) =>
                                        updateForm('instructor', value)
                                    }
                                    placeholder="Choose an instructor"
                                    disabled={!form.courseId || loading}
                                    options={instructorOptions}
                                    />
                                </label>

                                <label>
                                    Eligible major
   <PageDropdown
    value={form.major}
    onChange={(value) => updateForm('major', value)}
    placeholder="Select major"
    disabled={
        !selectedCourse || courseMajors.length === 0
    }
    options={[
        ...(editingOffering 
            ? [
                { value: 'CS', label: 'CS' },
                { value: 'DMET', label: 'DMET' },
                { value: 'BOTH', label: 'Both (CS + DMET)' }
              ]
            : [
                ...courseMajors.map((major) => ({
                    value: major,
                    label: major,
                })),
                ...(courseMajors.includes('CS') && courseMajors.includes('DMET')
                ? [{
                    value: 'BOTH',
                    label: 'Both (CS + DMET)',
                    }]
                : []),
              ]
        ),
    ]}
/>
                                </label>

                                <label>
                                    Eligible semester
                                    <PageDropdown
                                    value={form.semester}
                                    onChange={(value) =>
                                        updateForm('semester', value)
                                    }
                                    placeholder={
                                        courseSemesters.length === 0
                                        ? 'No recommended semester'
                                        : 'Select semester'
                                    }
                                    disabled={
                                        !selectedCourse || courseSemesters.length === 0
                                    }
                                    options={semesterOptions}
                                    />
                                </label>

                                <label>
                                    Minimum enrollment
                                    <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={form.minEnrollment}
                                    onChange={(event) =>
                                        updateForm('minEnrollment', event.target.value)
                                    }
                                    required
                                    />
                                </label>

                                <label>
                                    Price (EGP)
                                    <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={form.price}
                                    onChange={(event) =>
                                        updateForm('price', event.target.value)
                                    }
                                    required
                                    />
                                </label>

                                <label>
                                    Registration deadline
                                  <input
    type="date"
    value={form.registrationDeadline}
    onChange={(event) =>
        updateForm(
            'registrationDeadline',
            event.target.value
        )
    }
   min={(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
})()}
    required
/>
                                </label>
                                </div>
                            </div>

                            <div className="summer-form-section">
                                <div className="summer-schedule-heading">
                                <h3>Course schedule</h3>

                                <button
                                    type="button"
                                    className="summer-add-slot"
                                    onClick={addSlot}
                                    disabled={loading}
                                >
                                    + Add slot
                                </button>
                                </div>

                                <div className="summer-slots">
                                {form.slots.map((slot, index) => (
                                    <div className="summer-slot" key={index}>
                                    <div className="summer-slot__header">
                                        <strong>Slot {index + 1}</strong>

                                        {form.slots.length > 1 && (
                                        <button
                                            type="button"
                                            className="summer-remove-slot"
                                            onClick={() => removeSlot(index)}
                                            disabled={loading}
                                        >
                                            Remove
                                        </button>
                                        )}
                                    </div>

                                    <div className="summer-form-grid">
                                        <label>
                                        Slot type
                                        <PageDropdown
                                            value={slot.type}
                                            onChange={(value) =>
                                            updateSlot(index, 'type', value)
                                            }
                                            placeholder="Select slot type"
                                            disabled={loading}
                                            options={slotTypeOptions}
                                        />
                                        </label>

                                        <label>
                                        Group number
                                        <input
                                            type="number"
                                            min="1"
                                            step="1"
                                            value={slot.groupNumber}
                                            onChange={(event) =>
                                            updateSlot(
                                                index,
                                                'groupNumber',
                                                event.target.value
                                            )
                                            }
                                            required
                                        />
                                        </label>

                                        <label>
                                        Day
                                        <PageDropdown
                                            value={slot.day}
                                            onChange={(value) =>
                                            updateSlot(index, 'day', value)
                                            }
                                            placeholder="Select day"
                                            disabled={loading}
                                            options={dayOptions}
                                        />
                                        </label>

                                        <label>
                                        Room
                                        <input
                                            value={slot.room}
                                            onChange={(event) =>
                                            updateSlot(index, 'room', event.target.value)
                                            }
                                            placeholder="Room"
                                            required
                                        />
                                        </label>

                                        <label>
                                        Starts at
                                        <input
                                            type="time"
                                            value={slot.startTime}
                                            onChange={(event) =>
                                            updateSlot(
                                                index,
                                                'startTime',
                                                event.target.value
                                            )
                                            }
                                            required
                                        />
                                        </label>

                                        <label>
                                        Ends at
                                        <input
                                            type="time"
                                            value={slot.endTime}
                                            onChange={(event) =>
                                            updateSlot(
                                                index,
                                                'endTime',
                                                event.target.value
                                            )
                                            }
                                            required
                                        />
                                        </label>

                                        <label>
                                        Maximum capacity
                                        <input
                                            type="number"
                                            min="1"
                                            step="1"
                                            value={slot.maxCapacity}
                                            onChange={(event) =>
                                            updateSlot(
                                                index,
                                                'maxCapacity',
                                                event.target.value
                                            )
                                            }
                                            required
                                        />
                                        </label>
                                    </div>
                                    </div>
                                ))}
                                </div>
                            </div>

                            <div className="summer-finalize__actions">
                                <button
                                type="button"
                                className="btn btn--secondary"
                                onClick={() => {
                                    if (editingOffering) {
                                    cancelEditing();
                                    setStep(2);
                                    } else {
                                    handleStepChange(0);
                                    }
                                }}
                                disabled={loading}
                                >
                                {editingOffering ? 'Cancel editing' : 'Back'}
                                </button>

                                <button
                                className="btn btn--primary"
                                type="submit"
                                disabled={loading}
                                >
                                {loading
                                    ? editingOffering ? 'Saving...' : 'Creating...'
                                    : editingOffering ? 'Save changes' : 'Create offering'}
                                </button>

                                {!editingOffering && (
                              <button
    type="button"
    className="btn btn--secondary"
    onClick={() => handleStepChange(2)}
   disabled={
    loading ||
    (
        draftOfferings.length === 0 &&
        publishedOfferings.length === 0 &&
        cancelledOfferings.length === 0
    )
}
>
    Review offerings →
</button>
                                )}
                            </div>
                            </form>
                        )}
                        </section>
                    )}

                    {!loading && results && step === 2 && (
    <section className="summer-finalize__content summer-finalize__final">

        <div className="summer-finalize__final-heading">
            <div>
                <p>
                    Review draft and published Summer offerings.
                    Publish drafts when they are ready, then evaluate
                    published offerings after their registration deadlines.
                </p>
            </div>

            <span
                className={`summer-finalize__final-count ${
                    summary ? 'done' : ''
                }`}
            >
                {publishedOfferings.length} published
            </span>
        </div>

        {/* DRAFT OFFERINGS */}
        <div className="summer-form-section">
            <h3>Draft Offerings</h3>

            {draftOfferings.length > 0 ? (
                <div className="summer-finalize__created-list">
                    {draftOfferings.map((offering) => (
                        <div
                            className="summer-finalize__created-item"
                            key={offering._id}
                        >
                            <button
                                type="button"
                                className="summer-finalize__created-info"
                                onClick={() => handleEditOffering(offering)}
                                disabled={loading}
                                title="Edit this draft"
                            >
                                <strong>
                                    {offering.course?.courseCode || 'Course'}
                                </strong>

                                <span>
                                    {offering.course?.courseName ||
                                        offering.course?.name ||
                                        'Summer offering'}
                                </span>

                                <span>
                                    Minimum enrollment: {offering.minEnrollment}
                                </span>

                                <span>
                                    Registration deadline:{' '}
                                    {offering.registrationDeadline
                                        ? new Date(
                                            offering.registrationDeadline
                                        ).toLocaleDateString()
                                        : 'Not set'}
                                </span>
                            </button>

                            <button
                                type="button"
                                className="btn btn--secondary"
                                onClick={() =>
                                    handlePublishOffering(offering._id)
                                }
                                disabled={loading}
                            >
                                Publish Offering
                            </button>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="summer-finalize__empty">
                    <p>There are no unpublished Summer offerings.</p>
                </div>
            )}
        </div>

            {/* PUBLISHED OFFERINGS */}
        <div className="summer-form-section">
            <h3>Published Offerings</h3>

            {publishedOfferings.length > 0 ? (
                <div className="summer-finalize__created-list">
                    {publishedOfferings.map((offering) => {
                        const deadline = offering.registrationDeadline
                            ? new Date(offering.registrationDeadline)
                            : null;

                        const deadlinePassed =
                            deadline &&
                            !Number.isNaN(deadline.getTime()) &&
                            deadline <= new Date();

                        return (
                            <div
                                className="summer-finalize__created-item"
                                key={offering._id}
                            >
                                <div className="summer-finalize__created-info">
                                    <strong>
                                        {offering.course?.courseCode || 'Course'}
                                    </strong>

                                    <span>
                                        {offering.course?.courseName ||
                                            offering.course?.name ||
                                            'Summer offering'}
                                    </span>

                                    <span>
                                        Minimum enrollment:{' '}
                                        {offering.minEnrollment}
                                    </span>

                                    <span>
                                        Registration deadline:{' '}
                                        {deadline
                                            ? deadline.toLocaleDateString()
                                            : 'Not set'}
                                    </span>

                                    <span className="summer-status eligible">
                                        {deadlinePassed
                                            ? 'Registration deadline passed'
                                            : 'Registration open'}
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="summer-finalize__empty">

                    <p>
                        Draft offerings will appear here after publication.
                    </p>
                </div>
            )}
        </div>

        {/* CANCELLED OFFERINGS */}
        <div className="summer-form-section">
            <h3>Cancelled Offerings</h3>

            {cancelledOfferings.length > 0 ? (
                <div className="summer-finalize__created-list">
                    {cancelledOfferings.map((offering) => (
                        <div
                            className="summer-finalize__created-item"
                            key={offering._id}
                        >
                            <div className="summer-finalize__created-info">
                                <strong>
                                    {offering.course?.courseCode || 'Course'}
                                </strong>

                                <span>
                                    {offering.course?.courseName ||
                                        offering.course?.name ||
                                        'Summer offering'}
                                </span>

                                <span>
                                    Minimum enrollment: {offering.minEnrollment}
                                </span>

                                <span className="summer-status ineligible">
                                    Cancelled
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="summer-finalize__empty">
                    <p>There are no cancelled Summer offerings.</p>
                </div>
            )}
        </div>

        {/* FINALIZATION SUMMARY */}

        {/* FINALIZATION SUMMARY */}
        {summary && (
            <div className="summer-finalize__completed">
                <span className="summer-finalize__completed-icon">✓</span>

                <div>
                    <strong>Finalization process completed</strong>

                    <p>
                        The backend processed the published offerings
                        whose registration deadlines had passed.
                    </p>

                    {Array.isArray(summary.cancelled) &&
                        summary.cancelled.length > 0 && (
                            <p>
                                Cancelled offerings: {summary.cancelled.length}
                            </p>
                        )}

                    {Number(summary.totalRefunds) > 0 && (
                        <p>
                            Refunds processed: {summary.totalRefunds}
                        </p>
                    )}

                    {Number(summary.notYetDue) > 0 && (
                        <p>
                            {summary.notYetDue} published offering
                            {Number(summary.notYetDue) === 1 ? ' is' : 's are'}{' '}
                            still within the registration period.
                        </p>
                    )}
                </div>
            </div>
        )}

    <div className="summer-finalize__actions">
    <button
        type="button"
        className="btn btn--secondary"
        onClick={() => handleStepChange(1)}
        disabled={loading}
    >
        Back
    </button>

    {duePublishedOfferings.length > 0 ? (
        <button
            type="button"
            className="btn btn--primary"
            onClick={openFinalizeConfirmation}
            disabled={loading}
        >
            Evaluate Due Offerings
        </button>
    ) : (
        <p className="summer-finalize__empty">
            No offerings are currently due for evaluation.
        </p>
    )}
</div>

    </section>
)}
                    
                    </div>
                </>
            )}
        </div>

       {/* FINALIZE CONFIRMATION MODAL */}
{confirmOpen && (
    <div
        className="summer-modal-overlay"
        onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
                setConfirmOpen(false);
            }
        }}
    >
        <div
            className="summer-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="summer-modal-title"
        >
            <div className="summer-modal__icon">!</div>

            <h3 id="summer-modal-title">
                Finalize Summer offerings?
            </h3>

            <p>
                You are about to evaluate {duePublishedOfferings.length}{' '}
                {duePublishedOfferings.length === 1
                    ? 'published offering'
                    : 'published offerings'} for{' '}
                <strong>{results?.term}</strong>.
            </p>

            <p className="summer-modal__secondary">
                Published offerings whose registration deadlines have passed
                will be checked against their minimum paid enrollment.
                Offerings that fail the minimum will be cancelled and paid
                students will receive Wallet refunds.
            </p>

            <div className="summer-modal__actions">
                <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => setConfirmOpen(false)}
                    disabled={loading}
                >
                    Back
                </button>

                <button
                    type="button"
                    className="btn btn--primary"
                    onClick={handleFinalize}
                    disabled={loading}
                >
                    Confirm finalization
                </button>
            </div>
        </div>
    </div>
)}

{/* PUBLISH / CANCEL CONFIRMATION MODAL */}
{actionConfirmation && (
    <div
        className="summer-modal-overlay"
        onMouseDown={(event) => {
            if (event.target === event.currentTarget && !loading) {
                setActionConfirmation(null);
            }
        }}
    >
        <div
            className="summer-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="summer-action-modal-title"
        >
            <div className="summer-modal__icon">!</div>

            <h3 id="summer-action-modal-title">
                {actionConfirmation.title}
            </h3>

            <p>{actionConfirmation.message}</p>

            <p className="summer-modal__secondary">
                {actionConfirmation.secondary}
            </p>

            <div className="summer-modal__actions">
                <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => setActionConfirmation(null)}
                    disabled={loading}
                >
                    Back
                </button>

                <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => {
                        if (actionConfirmation.type === 'publish') {
                            confirmPublishOffering(
                                actionConfirmation.offeringId
                            );
                        } else if (actionConfirmation.type === 'cancel') {
                            confirmCancelOffering(
                                actionConfirmation.offeringId
                            );
                        }
                    }}
                    disabled={loading}
                >
                    {actionConfirmation.confirmText}
                </button>
            </div>
        </div>
    </div>
)}
        </main>
    );
}