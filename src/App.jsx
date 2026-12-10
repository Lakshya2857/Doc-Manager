import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  FileText,
  Lock,
  Moon,
  Pencil,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  addPerson,
  addPersonSection,
  deleteDocument,
  deletePerson,
  deletePersonSection,
  getDocumentFileUrl,
  getPeople,
  getPersonDetails,
  renameDocument,
  renamePerson,
  renamePersonSection,
  searchAllDocuments,
  setAuthToken,
  uploadDocument,
} from './api';
import LoadingScreen from './components/LoadingScreen';
import AuthScreen from './components/AuthScreen';
import AddPersonModal from './components/AddPersonModal';
import AddDocumentSectionModal from './components/AddDocumentSectionModal';
import UploadDocModal from './components/UploadDocModal';
import PreviewModal from './components/PreviewModal';
import RenameModal from './components/RenameModal';

const THEME_KEY = 'doc_theme_v2';
const SAVED_EMAIL_KEY = 'doc_saved_email';

function normalizeCategory(cat) {
  if (!cat || cat.toLowerCase() === 'aadhar') return 'Aadhar Card';
  return cat;
}

export default function App() {
  const [loadingDone, setLoadingDone] = useState(false);
  const [dark, setDark] = useState(
    () => localStorage.getItem(THEME_KEY) !== 'light'
  );

  const [savedEmail, setSavedEmail] = useState(
    () => localStorage.getItem(SAVED_EMAIL_KEY) || ''
  );
  const [user, setUser] = useState(null);

  const [people, setPeople] = useState([]);
  const [homeSearch, setHomeSearch] = useState('');
  const [homeDocResults, setHomeDocResults] = useState([]);
  const [showAddPerson, setShowAddPerson] = useState(false);

  const [selectedPerson, setSelectedPerson] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [docSearch, setDocSearch] = useState('');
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

  const handleLock = () => {
    setAuthToken('');
    setUser(null);
    setPeople([]);
    setSelectedPerson(null);
    setDocuments([]);
    setHomeSearch('');
    setDocSearch('');
    setPreviewDoc(null);
  };

  const handleAuthenticated = ({ token, user: authedUser }) => {
    setAuthToken(token);
    localStorage.setItem(SAVED_EMAIL_KEY, authedUser.email);
    setSavedEmail(authedUser.email);
    setUser(authedUser);
    setError('');
  };

  const handleClearSavedEmail = () => {
    localStorage.removeItem(SAVED_EMAIL_KEY);
    setSavedEmail('');
  };

  const loadPeople = useCallback(async () => {
    if (!user) return;
    try {
      const list = await getPeople();
      setPeople(list);
      setError('');
    } catch (err) {
      if (err.status === 401) {
        handleLock();
        return;
      }
      setError(err.message || 'Unable to load people');
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadPeople();
    }
  }, [user, loadPeople]);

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
    }, 180);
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
    } catch (err) {
      setError(err.message || 'Unable to open person');
    } finally {
      setBusy(false);
    }
  };

  const handleAddPerson = async (name) => {
    const created = await addPerson(name);
    setPeople((prev) => [created, ...prev]);
  };

  const handleDeletePerson = async (person) => {
    if (!window.confirm(`Delete "${person.name}" and all their documents?`)) return;
    try {
      await deletePerson(person._id);
      setPeople((prev) => prev.filter((p) => p._id !== person._id));
      if (selectedPerson?._id === person._id) {
        setSelectedPerson(null);
        setDocuments([]);
      }
    } catch (err) {
      setError(err.message || 'Delete failed');
    }
  };

  const handleAddDocumentSection = async ({ name, files = [], onProgress }) => {
    if (!selectedPerson) return;
    const updatedPerson = await addPersonSection(selectedPerson._id, name);
    setSelectedPerson(updatedPerson);
    const uploaded = [];
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      if (onProgress) onProgress(i + 1, files.length);
      const baseTitle = file.name.replace(/\.[^/.]+$/, '') || name;
      const title = files.length === 1 ? name : `${name} - ${baseTitle}`;
      const created = await uploadDocument(selectedPerson._id, {
        file,
        category: name,
        title,
      });
      uploaded.push(created);
    }
    if (uploaded.length > 0) {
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
    const uploaded = [];
    for (let i = 0; i < items.length; i += 1) {
      if (onProgress) onProgress(i + 1, items.length);
      const created = await uploadDocument(selectedPerson._id, {
        file: items[i].file,
        category,
        title: items[i].title,
      });
      uploaded.push(created);
    }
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

  const filteredPeople = useMemo(() => {
    const q = homeSearch.trim().toLowerCase();
    if (!q) return people;
    return people.filter((p) => p.name.toLowerCase().includes(q));
  }, [people, homeSearch]);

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
            <button
              type="button"
              className="brand-btn"
              onClick={() => {
                setSelectedPerson(null);
                setDocuments([]);
                setDocSearch('');
              }}
            >
              <span className="brand-dot" />
              <span>Doc Manager</span>
            </button>

            <div className="topbar-actions">
              {user && (
                <button
                  type="button"
                  className="theme-toggle"
                  onClick={handleLock}
                  title="Lock Doc Manager"
                  aria-label="Lock"
                >
                  <Lock size={16} />
                  <span className="hide-xs">Lock</span>
                </button>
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
                <span>{dark ? 'Light' : 'Night'}</span>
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
                <div key="home" className="view-stage">
                  <div className="controls-row">
                    <div className="search-box">
                      <Search size={18} className="search-icon" />
                      <input
                        type="text"
                        className="search-input"
                        placeholder="Search person or document..."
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
                      <Plus size={19} />
                      <span>Add Person</span>
                    </button>
                  </div>

                  {filteredPeople.length > 0 ? (
                    <div className="people-grid">
                      {filteredPeople.map((person, idx) => (
                        <div
                          key={person._id}
                          className="person-card"
                          style={{ '--i': idx }}
                        >
                          <button
                            type="button"
                            className="person-open-btn"
                            onClick={() => openPerson(person)}
                            disabled={busy}
                          >
                            <span className="person-avatar">
                              {person.name.charAt(0).toUpperCase()}
                            </span>
                            <span className="person-name">{person.name}</span>
                          </button>

                          <div className="doc-actions">
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => setRenameTarget({ type: 'person', person })}
                              title="Rename person"
                              aria-label={`Rename ${person.name}`}
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn danger"
                              onClick={() => handleDeletePerson(person)}
                              title="Delete person"
                              aria-label={`Delete ${person.name}`}
                            >
                              <Trash2 size={17} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    !homeSearch && (
                      <div className="empty-state">
                        Click <strong>+ Add Person</strong> to get started.
                      </div>
                    )
                  )}

                  {homeSearch.trim() && (
                    <>
                      {filteredPeople.length === 0 && homeDocResults.length === 0 && (
                        <div className="empty-state">No matching person or document.</div>
                      )}

                      {homeDocResults.length > 0 && (
                        <>
                          <div className="search-section-label">Documents</div>
                          <div className="search-doc-list">
                            {homeDocResults.map((doc) => {
                              const downloadHref = getDocumentFileUrl(doc, true);
                              return (
                                <div key={doc._id} className="doc-item">
                                  <button
                                    type="button"
                                    className="doc-open-btn"
                                    onClick={() => setPreviewDoc(doc)}
                                  >
                                    <FileText size={18} color="#51afe3" />
                                    <div style={{ minWidth: 0 }}>
                                      <div className="doc-title">{doc.title}</div>
                                      <div className="search-doc-meta">
                                        {doc.personId?.name || 'Unknown'}
                                      </div>
                                    </div>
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
                                    <a
                                      href={downloadHref}
                                      download={doc.originalName || doc.title}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="icon-btn"
                                      title="Download"
                                    >
                                      <Download size={16} />
                                    </a>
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
                    <button
                      type="button"
                      className="back-btn"
                      onClick={() => {
                        setSelectedPerson(null);
                        setDocuments([]);
                        setDocSearch('');
                      }}
                    >
                      <ArrowLeft size={17} />
                      <span>Back</span>
                    </button>

                    <h1 className="person-title">{selectedPerson.name}</h1>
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
                      return (
                        <section
                          key={sectionName}
                          className="doc-column"
                          style={{ '--i': colIdx }}
                        >
                          <div className="doc-column-header">
                            <h2 className="doc-column-title">{sectionName}</h2>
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

                          {colDocs.length > 0 ? (
                            <div className="doc-list">
                              {colDocs.map((doc, docIdx) => {
                                const downloadHref = getDocumentFileUrl(doc, true);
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
                                      <FileText size={18} color="#51afe3" />
                                      <span className="doc-title">{doc.title}</span>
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
                                      <a
                                        href={downloadHref}
                                        download={doc.originalName || doc.title}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="icon-btn"
                                        title="Download"
                                        aria-label={`Download ${doc.title}`}
                                      >
                                        <Download size={16} />
                                      </a>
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
                            <div className="column-empty">No documents</div>
                          )}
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
