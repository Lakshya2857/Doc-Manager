import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Image as ImageIcon,
  Lock,
  LogOut,
  Moon,
  Pencil,
  Plus,
  Search,
  Stethoscope,
  Sun,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  addPerson,
  addPersonSection,
  deleteDocument,
  deletePerson,
  deletePersonSection,
  downloadDocumentFile,
  getPeople,
  getPersonDetails,
  renameDocument,
  renamePerson,
  renamePersonSection,
  searchAllDocuments,
  setAuthToken,
  uploadDocument,
} from './api';
import { compressImageIfNeeded } from './utils/compressImage';
import LoadingScreen from './components/LoadingScreen';
import AuthScreen from './components/AuthScreen';
import AddPersonModal from './components/AddPersonModal';
import AddDocumentSectionModal from './components/AddDocumentSectionModal';
import UploadDocModal from './components/UploadDocModal';
import PreviewModal from './components/PreviewModal';
import RenameModal from './components/RenameModal';

const THEME_KEY = 'doc_theme_v2';
const SAVED_EMAIL_KEY = 'doc_saved_email';
const SESSION_USER_KEY = 'doc_session_user';
const SESSION_INTRO_KEY = 'doc_intro_seen';
const SESSION_PERSON_KEY = 'doc_active_person_id';
const SESSION_SLOT_KEY = 'doc_active_slot';

function getPersonRole(person) {
  return person?.role === 'staff' ? 'staff' : 'doctor';
}

function normalizeCategory(cat) {
  if (!cat || cat.toLowerCase() === 'aadhar') return 'Aadhar Card';
  return cat;
}

function isPdfDoc(doc) {
  return (
    doc?.mimeType?.includes('pdf') ||
    doc?.originalName?.toLowerCase().endsWith('.pdf') ||
    doc?.fileUrl?.toLowerCase().endsWith('.pdf')
  );
}

function readInitialUser() {
  try {
    const token = sessionStorage.getItem('doc_session_token');
    const raw = sessionStorage.getItem(SESSION_USER_KEY);
    if (!token || !raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function readInitialPersonId() {
  const hashMatch = window.location.hash.match(/^#person=([a-f0-9]+)$/i);
  if (hashMatch) return hashMatch[1];
  return sessionStorage.getItem(SESSION_PERSON_KEY) || '';
}

function persistActivePersonId(id) {
  if (id) {
    sessionStorage.setItem(SESSION_PERSON_KEY, id);
    if (window.location.hash !== `#person=${id}`) {
      window.history.replaceState(null, '', `#person=${id}`);
    }
  } else {
    sessionStorage.removeItem(SESSION_PERSON_KEY);
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }
}

export default function App() {
  const [loadingDone, setLoadingDone] = useState(
    () => sessionStorage.getItem(SESSION_INTRO_KEY) === '1'
  );
  const [dark, setDark] = useState(
    () => localStorage.getItem(THEME_KEY) !== 'light'
  );

  const [savedEmail, setSavedEmail] = useState(
    () => localStorage.getItem(SAVED_EMAIL_KEY) || ''
  );
  const [user, setUser] = useState(readInitialUser);

  const [people, setPeople] = useState([]);
  const [activeSlot, setActiveSlot] = useState(
    () => (sessionStorage.getItem(SESSION_SLOT_KEY) === 'staff' ? 'staff' : 'doctor')
  );
  const [homeSearch, setHomeSearch] = useState('');
  const [homeDocResults, setHomeDocResults] = useState([]);
  const [showAddPerson, setShowAddPerson] = useState(false);

  const [selectedPerson, setSelectedPerson] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [docSearch, setDocSearch] = useState('');
  const [collapsedSections, setCollapsedSections] = useState({});
  const [showAddDocSection, setShowAddDocSection] = useState(false);
  const [uploadCategory, setUploadCategory] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [renameTarget, setRenameTarget] = useState(null);

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }, [dark]);

  const toggleTheme = () => {
    setDark((prev) => {
      const next = !prev;
      localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
      return next;
    });
  };

  const clearActiveSession = () => {
    setAuthToken('');
    sessionStorage.removeItem(SESSION_USER_KEY);
    setUser(null);
    setPeople([]);
    setSelectedPerson(null);
    setDocuments([]);
    setHomeSearch('');
    setDocSearch('');
    setPreviewDoc(null);
  };

  const handleLock = () => {
    clearActiveSession();
  };

  const handleSignOut = () => {
    clearActiveSession();
    persistActivePersonId('');
    localStorage.removeItem(SAVED_EMAIL_KEY);
    setSavedEmail('');
  };

  const handleAuthenticated = ({ token, user: authedUser }) => {
    setAuthToken(token);
    sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(authedUser));
    localStorage.setItem(SAVED_EMAIL_KEY, authedUser.email);
    setSavedEmail(authedUser.email);
    setUser(authedUser);
    setError('');
  };

  const handleClearSavedEmail = () => {
    localStorage.removeItem(SAVED_EMAIL_KEY);
    setSavedEmail('');
  };

  const loadWorkspace = useCallback(async () => {
    if (!user) return;
    const activePersonId = readInitialPersonId();
    try {
      const [list, personData] = await Promise.all([
        getPeople(),
        activePersonId
          ? getPersonDetails(activePersonId).catch(() => null)
          : Promise.resolve(null),
      ]);
      setPeople(list);
      if (personData?.person) {
        setSelectedPerson(personData.person);
        setDocuments(personData.documents || []);
      } else if (activePersonId) {
        persistActivePersonId('');
      }
      setError('');
    } catch (err) {
      if (err.status === 401) {
        clearActiveSession();
        return;
      }
      setError(err.message || 'Unable to load people');
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadWorkspace();
    }
  }, [user, loadWorkspace]);

  useEffect(() => {
    const q = homeSearch.trim();
    if (!user || !q || selectedPerson) {
      setHomeDocResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const docs = await searchAllDocuments(q);
        setHomeDocResults(docs);
      } catch {
        setHomeDocResults([]);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [user, homeSearch, selectedPerson]);

  const openPerson = async (person) => {
    setBusy(true);
    setError('');
    try {
      const data = await getPersonDetails(person._id);
      setSelectedPerson(data.person);
      setDocuments(data.documents);
      setDocSearch('');
      setCollapsedSections({});
      persistActivePersonId(data.person._id);
    } catch (err) {
      setError(err.message || 'Unable to open person');
    } finally {
      setBusy(false);
    }
  };

  const goHome = () => {
    setSelectedPerson(null);
    setDocuments([]);
    setDocSearch('');
    persistActivePersonId('');
  };

  const handleRestartFromStart = () => {
    goHome();
    setHomeSearch('');
    setHomeDocResults([]);
    setPreviewDoc(null);
    setShowAddPerson(false);
    setShowAddDocSection(false);
    setUploadCategory(null);
    setRenameTarget(null);
    setLoadingDone(false);
  };

  const switchSlot = (slot) => {
    setActiveSlot(slot);
    sessionStorage.setItem(SESSION_SLOT_KEY, slot);
  };

  const handleAddPerson = async (name, targetRole) => {
    const role = targetRole === 'staff' ? 'staff' : targetRole === 'doctor' ? 'doctor' : activeSlot;
    const created = await addPerson(name, role);
    setPeople((prev) => [...prev, created]);
    if (role !== activeSlot) {
      switchSlot(role);
    }
  };

  const handleDeletePerson = async (person) => {
    if (!window.confirm(`Delete "${person.name}" and all their documents?`)) return;
    try {
      await deletePerson(person._id);
      setPeople((prev) => prev.filter((p) => p._id !== person._id));
      if (selectedPerson?._id === person._id) {
        goHome();
      }
    } catch (err) {
      setError(err.message || 'Delete failed');
    }
  };

  const uploadBatchFast = async (personId, entries, category, onProgress) => {
    let completed = 0;
    let nextIdx = 0;
    const total = entries.length;
    const results = new Array(total);
    const workerCount = Math.min(2, total);

    const runWorker = async () => {
      while (nextIdx < total) {
        const currentIdx = nextIdx;
        nextIdx += 1;
        const entry = entries[currentIdx];
        const optimizedFile = await compressImageIfNeeded(entry.file);
        const created = await uploadDocument(personId, {
          file: optimizedFile,
          category,
          title: entry.title,
        });
        results[currentIdx] = created;
        completed += 1;
        if (onProgress) onProgress(completed, total);
      }
    };

    await Promise.all(Array.from({ length: workerCount }, runWorker));
    return results;
  };

  const handleAddDocumentSection = async ({ name, files = [], onProgress }) => {
    if (!selectedPerson) return;
    const updatedPerson = await addPersonSection(selectedPerson._id, name);
    setSelectedPerson(updatedPerson);
    if (files.length > 0) {
      const entries = files.map((file) => {
        const baseTitle = file.name.replace(/\.[^/.]+$/, '') || name;
        return {
          file,
          title: files.length === 1 ? name : `${name} - ${baseTitle}`,
        };
      });
      const uploaded = await uploadBatchFast(
        selectedPerson._id,
        entries,
        name,
        onProgress
      );
      setDocuments((prev) => [...uploaded.reverse(), ...prev]);
    }
  };

  const handleDeleteSection = async (sectionName) => {
    if (!selectedPerson) return;
    if (!window.confirm(`Delete "${sectionName}" and its documents?`)) return;
    try {
      const res = await deletePersonSection(selectedPerson._id, sectionName);
      setSelectedPerson(res.person);
      setDocuments((prev) =>
        prev.filter(
          (d) => normalizeCategory(d.category).toLowerCase() !== sectionName.toLowerCase()
        )
      );
    } catch (err) {
      setError(err.message || 'Could not remove section');
    }
  };

  const handleUploadDoc = async ({ items, category, onProgress }) => {
    if (!selectedPerson) return;
    const uploaded = await uploadBatchFast(
      selectedPerson._id,
      items,
      category,
      onProgress
    );
    if (uploaded.length > 0) {
      setDocuments((prev) => [...uploaded.reverse(), ...prev]);
    }
  };

  const handleDeleteDoc = async (doc) => {
    if (!window.confirm(`Delete "${doc.title}"?`)) return;
    try {
      await deleteDocument(doc._id);
      setDocuments((prev) => prev.filter((d) => d._id !== doc._id));
      setHomeDocResults((prev) => prev.filter((d) => d._id !== doc._id));
      if (previewDoc?._id === doc._id) {
        setPreviewDoc(null);
      }
    } catch (err) {
      setError(err.message || 'Could not delete document');
    }
  };

  const handleRenameSubmit = async (newName) => {
    if (!renameTarget) return;
    if (renameTarget.type === 'person') {
      const updated = await renamePerson(renameTarget.person._id, newName);
      setPeople((prev) =>
        prev.map((p) => (p._id === updated._id ? { ...p, name: updated.name } : p))
      );
      if (selectedPerson?._id === updated._id) {
        setSelectedPerson((prev) => ({ ...prev, name: updated.name }));
      }
      return;
    }
    if (renameTarget.type === 'section' && selectedPerson) {
      const oldName = renameTarget.sectionName;
      const res = await renamePersonSection(selectedPerson._id, oldName, newName);
      setSelectedPerson(res.person);
      setDocuments((prev) =>
        prev.map((d) =>
          normalizeCategory(d.category).toLowerCase() === oldName.toLowerCase()
            ? { ...d, category: newName }
            : d
        )
      );
      return;
    }
    if (renameTarget.type === 'doc') {
      const updated = await renameDocument(renameTarget.doc._id, newName);
      setDocuments((prev) =>
        prev.map((d) => (d._id === updated._id ? { ...d, title: updated.title } : d))
      );
      setHomeDocResults((prev) =>
        prev.map((d) => (d._id === updated._id ? { ...d, title: updated.title } : d))
      );
      if (previewDoc?._id === updated._id) {
        setPreviewDoc((prev) => ({ ...prev, title: updated.title }));
      }
    }
  };

  const toggleSectionCollapse = (sectionName) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [sectionName]: !prev[sectionName],
    }));
  };

  const doctorCount = useMemo(
    () => people.filter((p) => getPersonRole(p) === 'doctor').length,
    [people]
  );

  const staffCount = useMemo(
    () => people.filter((p) => getPersonRole(p) === 'staff').length,
    [people]
  );

  const activeSlotPersonIds = useMemo(() => {
    const ids = new Set();
    for (const p of people) {
      if (getPersonRole(p) === activeSlot) {
        ids.add(String(p._id));
      }
    }
    return ids;
  }, [people, activeSlot]);

  const scopedHomeDocResults = useMemo(() => {
    return homeDocResults.filter((doc) => {
      const pid = doc.personId?._id || doc.personId;
      return activeSlotPersonIds.has(String(pid));
    });
  }, [homeDocResults, activeSlotPersonIds]);

  const slotNumbers = useMemo(() => {
    const map = new Map();
    let num = 1;
    for (const p of people) {
      if (getPersonRole(p) === activeSlot) {
        map.set(p._id, num);
        num += 1;
      }
    }
    return map;
  }, [people, activeSlot]);

  const filteredPeople = useMemo(() => {
    const q = homeSearch.trim().toLowerCase();
    return people.filter((p) => {
      if (getPersonRole(p) !== activeSlot) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q);
    });
  }, [people, activeSlot, homeSearch]);

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.originalName?.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q)
    );
  }, [documents, docSearch]);

  const sections = useMemo(() => {
    const base =
      Array.isArray(selectedPerson?.sections) && selectedPerson.sections.length > 0
        ? [...selectedPerson.sections]
        : ['Aadhar Card'];
    if (!base.some((s) => s.toLowerCase() === 'aadhar card')) {
      base.unshift('Aadhar Card');
    }
    for (const d of documents) {
      const cat = normalizeCategory(d.category);
      if (!base.some((s) => s.toLowerCase() === cat.toLowerCase())) {
        base.push(cat);
      }
    }
    return base;
  }, [selectedPerson, documents]);

  const handleLoadingDone = useCallback(() => {
    sessionStorage.setItem(SESSION_INTRO_KEY, '1');
    setLoadingDone(true);
  }, []);

  return (
    <>
      {!loadingDone && <LoadingScreen onDone={handleLoadingDone} />}

      <div className="ambient-bg" aria-hidden="true">
        <span className="ambient-orb orb-1" />
        <span className="ambient-orb orb-2" />
      </div>

      <div className="app-shell">
        <header className="topbar">
          <div className="topbar-inner">
            <button type="button" className="brand-btn" onClick={handleRestartFromStart}>
              <span className="brand-dot" />
              <span>Doc Manager</span>
            </button>

            <div className="topbar-actions">
              {user && (
                <>
                  <button
                    type="button"
                    className="theme-toggle"
                    onClick={handleLock}
                    title="Lock screen"
                    aria-label="Lock"
                  >
                    <Lock size={16} />
                    <span className="hide-xs">Lock</span>
                  </button>
                  <button
                    type="button"
                    className="theme-toggle danger-outline"
                    onClick={handleSignOut}
                    title="Sign out"
                    aria-label="Sign Out"
                  >
                    <LogOut size={16} />
                    <span className="hide-xs">Sign Out</span>
                  </button>
                </>
              )}

              <button
                type="button"
                className="theme-toggle"
                onClick={toggleTheme}
                aria-label="Toggle night mode"
              >
                <span className="theme-icon-wrap">
                  {dark ? <Sun size={17} /> : <Moon size={17} />}
                </span>
                <span className="hide-xs">{dark ? 'Light' : 'Night'}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="main-container">
          {!user ? (
            <AuthScreen
              savedEmail={savedEmail}
              onAuthenticated={handleAuthenticated}
              onClearSavedEmail={handleClearSavedEmail}
            />
          ) : (
            <>
              {error && <div className="error-banner">{error}</div>}

              {!selectedPerson ? (
                <div key="home" className="view-stage home-stage">
                  <div className="slot-tabs" role="tablist" aria-label="Member categories">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeSlot === 'doctor'}
                      className={`slot-tab ${activeSlot === 'doctor' ? 'active' : ''}`}
                      onClick={() => switchSlot('doctor')}
                    >
                      <Stethoscope size={16} />
                      <span>Doctor</span>
                      <span className="slot-count">{doctorCount}</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeSlot === 'staff'}
                      className={`slot-tab ${activeSlot === 'staff' ? 'active' : ''}`}
                      onClick={() => switchSlot('staff')}
                    >
                      <Users size={16} />
                      <span>Staff</span>
                      <span className="slot-count">{staffCount}</span>
                    </button>
                  </div>

                  <div className="controls-row">
                    <div className="search-box">
                      <Search size={17} className="search-icon" />
                      <input
                        type="text"
                        className="search-input"
                        placeholder={
                          activeSlot === 'staff'
                            ? 'Search staff or document...'
                            : 'Search doctor or document...'
                        }
                        value={homeSearch}
                        onChange={(e) => setHomeSearch(e.target.value)}
                      />
                      {homeSearch && (
                        <button
                          type="button"
                          className="clear-search-btn"
                          onClick={() => setHomeSearch('')}
                          aria-label="Clear search"
                        >
                          <X size={16} />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => setShowAddPerson(true)}
                    >
                      <Plus size={18} />
                      <span>Add Member</span>
                    </button>
                  </div>

                  {filteredPeople.length > 0 ? (
                    <div className="people-list-panel">
                      {filteredPeople.map((person, idx) => (
                        <div
                          key={person._id}
                          className="person-row"
                          style={{ '--i': idx }}
                        >
                          <button
                            type="button"
                            className="person-row-main"
                            onClick={() => openPerson(person)}
                            disabled={busy}
                          >
                            <span className="person-row-avatar">
                              {slotNumbers.get(person._id) ?? idx + 1}
                            </span>
                            <span className="person-name">{person.name}</span>
                          </button>

                          <div className="person-row-right">
                            <div className="person-row-actions">
                              <button
                                type="button"
                                className="icon-btn"
                                onClick={() => setRenameTarget({ type: 'person', person })}
                                title="Rename person"
                                aria-label={`Rename ${person.name}`}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn danger"
                                onClick={() => handleDeletePerson(person)}
                                title="Delete person"
                                aria-label={`Delete ${person.name}`}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                            <button
                              type="button"
                              className="person-row-chevron"
                              onClick={() => openPerson(person)}
                              aria-label={`Open ${person.name}`}
                            >
                              <ChevronRight size={18} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    !homeSearch && (
                      <button
                        type="button"
                        className="empty-state-btn"
                        onClick={() => setShowAddPerson(true)}
                      >
                        <span className="empty-state-icon">
                          <UserPlus size={20} />
                        </span>
                        <span className="empty-state-title">
                          {activeSlot === 'staff'
                            ? 'Add your first staff member'
                            : 'Add your first doctor'}
                        </span>
                        <span className="empty-state-sub">
                          Tap here to create a folder in{' '}
                          {activeSlot === 'staff' ? 'Staff' : 'Doctor'}
                        </span>
                      </button>
                    )
                  )}

                  {homeSearch.trim() && (
                    <>
                      {filteredPeople.length === 0 && scopedHomeDocResults.length === 0 && (
                        <div className="empty-state">
                          No matching {activeSlot} or document.
                        </div>
                      )}

                      {scopedHomeDocResults.length > 0 && (
                        <>
                          <div className="search-section-label">Documents</div>
                          <div className="people-list-panel">
                            {scopedHomeDocResults.map((doc) => {
                              const pdf = isPdfDoc(doc);
                              return (
                                <div key={doc._id} className="person-row">
                                  <button
                                    type="button"
                                    className="person-row-main"
                                    onClick={() => setPreviewDoc(doc)}
                                  >
                                    <span className="doc-file-badge">
                                      {pdf ? (
                                        <FileText size={16} />
                                      ) : (
                                        <ImageIcon size={16} />
                                      )}
                                    </span>
                                    <span className="doc-info-col">
                                      <span className="doc-title">{doc.title}</span>
                                      <span className="search-doc-meta">
                                        {doc.personId?.name || 'Unknown'} ·{' '}
                                        {pdf ? 'PDF' : 'IMAGE'}
                                      </span>
                                    </span>
                                  </button>
                                  <div className="doc-actions">
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      onClick={() => setRenameTarget({ type: 'doc', doc })}
                                      title="Rename"
                                      aria-label={`Rename ${doc.title}`}
                                    >
                                      <Pencil size={15} />
                                    </button>
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      onClick={() => downloadDocumentFile(doc)}
                                      title="Download"
                                      aria-label={`Download ${doc.title}`}
                                    >
                                      <Download size={16} />
                                    </button>
                                    <button
                                      type="button"
                                      className="icon-btn danger"
                                      onClick={() => handleDeleteDoc(doc)}
                                      title="Delete"
                                    >
                                      <Trash2 size={16} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div key={selectedPerson._id} className="view-stage">
                  <div className="person-header">
                    <button type="button" className="back-btn" onClick={goHome}>
                      <ArrowLeft size={16} />
                      <span>Back</span>
                    </button>

                    <div className="person-identity">
                      <span className="person-avatar">
                        {selectedPerson.name.charAt(0).toUpperCase()}
                      </span>
                      <h1 className="person-title">{selectedPerson.name}</h1>
                    </div>
                  </div>

                  <div className="controls-row">
                    <div className="search-box">
                      <Search size={18} className="search-icon" />
                      <input
                        type="text"
                        className="search-input"
                        placeholder="Search document..."
                        value={docSearch}
                        onChange={(e) => setDocSearch(e.target.value)}
                      />
                      {docSearch && (
                        <button
                          type="button"
                          className="clear-search-btn"
                          onClick={() => setDocSearch('')}
                          aria-label="Clear search"
                        >
                          <X size={16} />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => setShowAddDocSection(true)}
                    >
                      <Plus size={19} />
                      <span>Add New Document</span>
                    </button>
                  </div>

                  <div className="columns-grid">
                    {sections.map((sectionName, colIdx) => {
                      const colDocs = filteredDocs.filter(
                        (d) =>
                          normalizeCategory(d.category).toLowerCase() ===
                          sectionName.toLowerCase()
                      );
                      const isAadhar = sectionName.toLowerCase() === 'aadhar card';
                      const isCollapsed = Boolean(collapsedSections[sectionName]);
                      return (
                        <section
                          key={sectionName}
                          className={`doc-column ${isCollapsed ? 'collapsed' : ''}`}
                          style={{ '--i': colIdx }}
                        >
                          <div className="doc-column-header">
                            <button
                              type="button"
                              className="doc-column-toggle"
                              onClick={() => toggleSectionCollapse(sectionName)}
                              aria-expanded={!isCollapsed}
                            >
                              <ChevronDown
                                size={18}
                                className={`col-chevron ${isCollapsed ? 'rotated' : ''}`}
                              />
                              <h2 className="doc-column-title">{sectionName}</h2>
                              <span className="col-count-pill">{colDocs.length}</span>
                            </button>

                            <div className="doc-column-actions">
                              <button
                                type="button"
                                className="col-add-btn"
                                onClick={() => setUploadCategory(sectionName)}
                              >
                                <Plus size={15} />
                                <span>Add</span>
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                onClick={() =>
                                  setRenameTarget({ type: 'section', sectionName })
                                }
                                title={`Rename ${sectionName}`}
                                aria-label={`Rename ${sectionName}`}
                              >
                                <Pencil size={15} />
                              </button>
                              {!isAadhar && (
                                <button
                                  type="button"
                                  className="icon-btn danger"
                                  onClick={() => handleDeleteSection(sectionName)}
                                  title={`Remove ${sectionName}`}
                                  aria-label={`Remove ${sectionName}`}
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                          </div>

                          <div
                            className={`col-collapse-wrap ${
                              isCollapsed ? 'is-collapsed' : ''
                            }`}
                          >
                            <div className="col-collapse-inner">
                              {colDocs.length > 0 ? (
                                <div className="doc-list">
                                  {colDocs.map((doc, docIdx) => {
                                    const pdf = isPdfDoc(doc);
                                    return (
                                      <div
                                        key={doc._id}
                                        className="doc-item"
                                        style={{ '--i': docIdx }}
                                      >
                                        <button
                                          type="button"
                                          className="doc-open-btn"
                                          onClick={() => setPreviewDoc(doc)}
                                        >
                                          <span className="doc-file-badge">
                                            {pdf ? (
                                              <FileText size={16} />
                                            ) : (
                                              <ImageIcon size={16} />
                                            )}
                                          </span>
                                          <span className="doc-info-col">
                                            <span className="doc-title">{doc.title}</span>
                                            <span className="doc-type-sub">
                                              {pdf ? 'PDF' : 'IMAGE'}
                                            </span>
                                          </span>
                                        </button>
                                        <div className="doc-actions">
                                          <button
                                            type="button"
                                            className="icon-btn"
                                            onClick={() =>
                                              setRenameTarget({ type: 'doc', doc })
                                            }
                                            title="Rename"
                                            aria-label={`Rename ${doc.title}`}
                                          >
                                            <Pencil size={15} />
                                          </button>
                                          <button
                                            type="button"
                                            className="icon-btn"
                                            onClick={() => downloadDocumentFile(doc)}
                                            title="Download"
                                            aria-label={`Download ${doc.title}`}
                                          >
                                            <Download size={16} />
                                          </button>
                                          <button
                                            type="button"
                                            className="icon-btn danger"
                                            onClick={() => handleDeleteDoc(doc)}
                                            title="Delete"
                                            aria-label={`Delete ${doc.title}`}
                                          >
                                            <Trash2 size={16} />
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className="column-empty-btn"
                                  onClick={() => setUploadCategory(sectionName)}
                                >
                                  <Upload size={16} />
                                  <span>Upload to {sectionName}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </section>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {showAddPerson && (
        <AddPersonModal
          role={activeSlot}
          onClose={() => setShowAddPerson(false)}
          onAdd={handleAddPerson}
        />
      )}

      {showAddDocSection && (
        <AddDocumentSectionModal
          onClose={() => setShowAddDocSection(false)}
          onAdd={handleAddDocumentSection}
        />
      )}

      {uploadCategory && (
        <UploadDocModal
          category={uploadCategory}
          sections={sections}
          onClose={() => setUploadCategory(null)}
          onUpload={handleUploadDoc}
        />
      )}

      {previewDoc && (
        <PreviewModal
          doc={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onDelete={handleDeleteDoc}
        />
      )}

      {renameTarget && (
        <RenameModal
          title={
            renameTarget.type === 'person'
              ? 'Rename Person'
              : renameTarget.type === 'section'
              ? 'Rename Field'
              : 'Rename Document'
          }
          label={
            renameTarget.type === 'person'
              ? 'Person Name'
              : renameTarget.type === 'section'
              ? 'Field Name'
              : 'Document Name'
          }
          initialValue={
            renameTarget.type === 'person'
              ? renameTarget.person.name
              : renameTarget.type === 'section'
              ? renameTarget.sectionName
              : renameTarget.doc.title
          }
          onClose={() => setRenameTarget(null)}
          onSave={handleRenameSubmit}
        />
      )}
    </>
  );
}
