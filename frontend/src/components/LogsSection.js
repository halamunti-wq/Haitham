import { useState, useEffect, useRef } from "react";
import axios from "axios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "./ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { ScrollArea } from "./ui/scroll-area";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./ui/collapsible";
import { toast } from "sonner";
import { 
  FileText, 
  Plus, 
  Clock, 
  User, 
  Calendar, 
  Paperclip, 
  Trash2, 
  History,
  AlertTriangle,
  Lock,
  ChevronDown,
  ChevronRight,
  Download,
  Filter
} from "lucide-react";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

// Color theme options
const COLOR_THEMES = [
  { id: "default", name: "Default", bg: "bg-card", border: "border-border" },
  { id: "blue", name: "Blue", bg: "bg-blue-50 dark:bg-blue-950", border: "border-blue-200 dark:border-blue-800" },
  { id: "green", name: "Green", bg: "bg-green-50 dark:bg-green-950", border: "border-green-200 dark:border-green-800" },
  { id: "yellow", name: "Yellow", bg: "bg-yellow-50 dark:bg-yellow-950", border: "border-yellow-200 dark:border-yellow-800" },
  { id: "red", name: "Red", bg: "bg-red-50 dark:bg-red-950", border: "border-red-200 dark:border-red-800" },
  { id: "purple", name: "Purple", bg: "bg-purple-50 dark:bg-purple-950", border: "border-purple-200 dark:border-purple-800" },
];

function getThemeClasses(themeId) {
  const theme = COLOR_THEMES.find(t => t.id === themeId) || COLOR_THEMES[0];
  return `${theme.bg} ${theme.border}`;
}

// Shift record with expandable notes (for Today's view)
function ShiftRecordItem({ record, isAdmin, onDeleteNote }) {
  const [isOpen, setIsOpen] = useState(record.child_notes?.length > 0);
  const hasNotes = record.child_notes && record.child_notes.length > 0;

  return (
    <div className="border rounded-lg overflow-hidden">
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger asChild>
          <div className="flex items-center justify-between p-3 bg-secondary/30 cursor-pointer hover:bg-secondary/50 transition-colors">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs ${
                record.shift_type === "M" ? "bg-yellow-500" :
                record.shift_type === "E" ? "bg-orange-500" :
                record.shift_type === "N" ? "bg-indigo-500" : "bg-gray-500"
              }`}>
                {record.shift_type}
              </div>
              <div className="min-w-0">
                <p className="font-medium truncate">{record.display_name}</p>
                <p className="text-xs text-muted-foreground">
                  @{record.user_name} • {record.watch_group || "No Group"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {hasNotes && (
                <Badge variant="secondary" className="text-xs">
                  {record.child_notes.length} note{record.child_notes.length > 1 ? "s" : ""}
                </Badge>
              )}
              {hasNotes ? (
                isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />
              ) : (
                <span className="text-xs text-muted-foreground">No notes</span>
              )}
            </div>
          </div>
        </CollapsibleTrigger>
        
        {hasNotes && (
          <CollapsibleContent>
            <div className="p-3 space-y-2 bg-background border-t">
              {record.child_notes.map((note) => (
                <div 
                  key={note.id} 
                  className={`p-2 rounded border ${getThemeClasses(note.color_theme)}`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <span className="text-xs text-muted-foreground">
                      <Clock className="w-3 h-3 inline mr-1" />
                      {new Date(note.created_at).toLocaleTimeString()}
                    </span>
                    {isAdmin && (
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        className="text-destructive hover:text-destructive h-5 px-1"
                        onClick={(e) => { e.stopPropagation(); onDeleteNote(note.id); }}
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    )}
                  </div>
                  {note.title && <h6 className="font-medium text-sm">{note.title}</h6>}
                  <p className="text-sm whitespace-pre-wrap">{note.body}</p>
                  {note.attachment_url && (
                    <a 
                      href={`${BACKEND_URL}${note.attachment_url}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-1"
                    >
                      <Paperclip className="w-3 h-3" />
                      {note.attachment_name || "Attachment"}
                    </a>
                  )}
                </div>
              ))}
            </div>
          </CollapsibleContent>
        )}
      </Collapsible>
    </div>
  );
}

// History Employee Item with expandable notes
function HistoryEmployeeItem({ employee, isAdmin, onDeleteNote }) {
  const [isOpen, setIsOpen] = useState(false);
  const hasNotes = employee.notes && employee.notes.length > 0;

  return (
    <div className="ml-4 py-1">
      {hasNotes ? (
        <Collapsible open={isOpen} onOpenChange={setIsOpen}>
          <CollapsibleTrigger asChild>
            <div className="flex items-center gap-2 cursor-pointer hover:bg-secondary/30 rounded px-2 py-1">
              {isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              <span className="text-sm italic">{employee.username}</span>
              <span className="text-sm text-muted-foreground">({employee.display_name})</span>
              <Badge variant="outline" className="text-xs ml-auto">
                {employee.notes.length} note{employee.notes.length > 1 ? "s" : ""}
              </Badge>
            </div>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="ml-6 mt-1 space-y-2">
              {employee.notes.map((note, idx) => (
                <div 
                  key={note.id || idx} 
                  className={`p-2 rounded border text-sm ${getThemeClasses(note.color_theme)}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      {note.title && <span className="font-medium">{note.title}: </span>}
                      <span className="whitespace-pre-wrap">{note.body}</span>
                    </div>
                    {isAdmin && (
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        className="text-destructive hover:text-destructive h-5 px-1"
                        onClick={() => onDeleteNote(note.id)}
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    )}
                  </div>
                  {note.attachment_url && (
                    <a 
                      href={`${BACKEND_URL}${note.attachment_url}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-1"
                    >
                      <Paperclip className="w-3 h-3" />
                      {note.attachment_name || "Attachment"}
                    </a>
                  )}
                </div>
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      ) : (
        <div className="flex items-center gap-2 px-2 py-1">
          <span className="w-3 h-3" /> {/* Spacer for alignment */}
          <span className="text-sm italic">{employee.username}</span>
          <span className="text-sm text-muted-foreground">({employee.display_name})</span>
        </div>
      )}
    </div>
  );
}

export default function LogsSection({ user, token }) {
  const [logsData, setLogsData] = useState(null);
  const [access, setAccess] = useState(null);
  const [loading, setLoading] = useState(false);
  const [addNoteDialog, setAddNoteDialog] = useState(false);
  const [historyDialog, setHistoryDialog] = useState(false);
  const [exportDialog, setExportDialog] = useState(false);
  const [noteData, setNoteData] = useState({ title: "", body: "", color_theme: "default" });
  const [attachmentFile, setAttachmentFile] = useState(null);
  
  // History state
  const [historyData, setHistoryData] = useState(null);
  const [historyYears, setHistoryYears] = useState([]);
  const [selectedYear, setSelectedYear] = useState(null);
  
  // Export state
  const [exportStartDate, setExportStartDate] = useState("");
  const [exportEndDate, setExportEndDate] = useState("");
  const [exporting, setExporting] = useState(false);
  
  const fileInputRef = useRef(null);

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  const isAdmin = user.role === "admin";

  useEffect(() => {
    fetchAccess();
    fetchTodayLogs();
  }, []);

  const fetchAccess = async () => {
    try {
      const response = await axios.get(`${API}/notebook/access`, config);
      setAccess(response.data);
    } catch (error) {
      console.error("Error fetching logs access:", error);
    }
  };

  const fetchTodayLogs = async () => {
    try {
      const response = await axios.get(`${API}/notebook/notes/today`, config);
      setLogsData(response.data);
    } catch (error) {
      console.error("Error fetching today's logs:", error);
    }
  };

  const fetchHistoryYears = async () => {
    try {
      const response = await axios.get(`${API}/logs/years`, config);
      const years = response.data.years || [];
      setHistoryYears(years);
      if (years.length > 0) {
        // Default to current year if available, otherwise first available year
        const currentYear = new Date().getFullYear();
        const defaultYear = years.includes(currentYear) ? currentYear : years[0];
        setSelectedYear(defaultYear);
        return defaultYear;
      }
    } catch (error) {
      console.error("Error fetching history years:", error);
    }
    return null;
  };

  const fetchHistory = async (year) => {
    setLoading(true);
    try {
      const response = await axios.get(`${API}/logs/history?year=${year}`, config);
      setHistoryData(response.data);
    } catch (error) {
      console.error("Error fetching history:", error);
      toast.error("Failed to load history");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenHistory = async () => {
    setHistoryDialog(true);
    const year = await fetchHistoryYears();
    if (year) {
      fetchHistory(year);
    }
  };

  const handleYearChange = (year) => {
    setSelectedYear(parseInt(year));
    fetchHistory(parseInt(year));
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteData.body.trim()) {
      toast.error("Note content is required");
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(`${API}/notebook/notes`, noteData, config);
      const noteId = response.data.id;

      if (attachmentFile) {
        const formData = new FormData();
        formData.append('file', attachmentFile);
        await axios.post(`${API}/notebook/notes/${noteId}/attachment`, formData, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data'
          }
        });
      }

      toast.success("Note added!");
      setAddNoteDialog(false);
      setNoteData({ title: "", body: "", color_theme: "default" });
      setAttachmentFile(null);
      fetchTodayLogs();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to add note");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteNote = async (noteId) => {
    if (!confirm("Delete this note?")) return;

    setLoading(true);
    try {
      await axios.delete(`${API}/notebook/notes/${noteId}`, config);
      toast.success("Note deleted!");
      fetchTodayLogs();
      if (selectedYear) {
        fetchHistory(selectedYear);
      }
    } catch (error) {
      toast.error("Failed to delete note");
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    if (!exportStartDate || !exportEndDate) {
      toast.error("Please select both start and end dates");
      return;
    }

    if (new Date(exportStartDate) > new Date(exportEndDate)) {
      toast.error("Start date must be before end date");
      return;
    }

    setExporting(true);
    try {
      const response = await axios.get(
        `${API}/logs/export?start_date=${exportStartDate}&end_date=${exportEndDate}`,
        {
          ...config,
          responseType: 'blob'
        }
      );

      // Create download link
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `logs_history_${exportStartDate}_to_${exportEndDate}.docx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success("Export downloaded successfully!");
      setExportDialog(false);
    } catch (error) {
      toast.error("Failed to export logs");
      console.error("Export error:", error);
    } finally {
      setExporting(false);
    }
  };

  const canAddNotes = access?.can_add_logs || access?.is_admin;

  return (
    <Card data-testid="logs-section">
      <CardHeader className="pb-2">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <FileText className="w-4 h-4 sm:w-5 sm:h-5" />
              Logs
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              {access?.is_admin 
                ? "Admin: Full access to logs" 
                : access?.can_add_logs 
                  ? `Active for ${access?.current_shift || "your"} shift (${{"M":"Morning","E":"Evening","N":"Night"}[access?.current_shift] || ""})`
                  : "View-only mode (outside your shift window)"}
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button 
              variant="outline" 
              size="sm" 
              onClick={handleOpenHistory}
              data-testid="logs-history-btn"
            >
              <History className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">History</span>
            </Button>
            
            {canAddNotes ? (
              <Dialog open={addNoteDialog} onOpenChange={setAddNoteDialog}>
                <DialogTrigger asChild>
                  <Button size="sm" data-testid="add-note-btn">
                    <Plus className="w-4 h-4 sm:mr-2" />
                    <span className="hidden sm:inline">Add Note</span>
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-[95vw] sm:max-w-lg">
                  <DialogHeader>
                    <DialogTitle>Add Note</DialogTitle>
                    <DialogDescription>
                      Create a new note entry. Your name, shift, and time will be recorded automatically.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleAddNote} className="space-y-4">
                    <div className="space-y-2">
                      <Label>Title (Optional)</Label>
                      <Input
                        placeholder="Note title..."
                        value={noteData.title}
                        onChange={(e) => setNoteData({ ...noteData, title: e.target.value })}
                        data-testid="note-title-input"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Note Content *</Label>
                      <Textarea
                        placeholder="Write your note..."
                        value={noteData.body}
                        onChange={(e) => setNoteData({ ...noteData, body: e.target.value })}
                        rows={4}
                        required
                        data-testid="note-body-input"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Color Theme</Label>
                      <Select 
                        value={noteData.color_theme} 
                        onValueChange={(v) => setNoteData({ ...noteData, color_theme: v })}
                      >
                        <SelectTrigger data-testid="note-color-select">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {COLOR_THEMES.map(theme => (
                            <SelectItem key={theme.id} value={theme.id}>
                              {theme.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Attachment (Optional)</Label>
                      <div className="flex gap-2">
                        <Input
                          type="file"
                          ref={fileInputRef}
                          onChange={(e) => setAttachmentFile(e.target.files[0])}
                          className="flex-1"
                          data-testid="note-attachment-input"
                        />
                        {attachmentFile && (
                          <Button 
                            type="button" 
                            variant="ghost" 
                            size="sm"
                            onClick={() => {
                              setAttachmentFile(null);
                              if (fileInputRef.current) fileInputRef.current.value = '';
                            }}
                          >
                            Clear
                          </Button>
                        )}
                      </div>
                    </div>
                    <DialogFooter className="flex-col sm:flex-row gap-2">
                      <Button type="button" variant="outline" onClick={() => setAddNoteDialog(false)} className="w-full sm:w-auto">
                        Cancel
                      </Button>
                      <Button type="submit" disabled={loading} className="w-full sm:w-auto" data-testid="submit-note-btn">
                        {loading ? "Adding..." : "Add Note"}
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            ) : (
              <Button size="sm" disabled>
                <Lock className="w-4 h-4 sm:mr-2" />
                <span className="hidden sm:inline">Locked</span>
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="p-3 sm:p-6">
        {/* Access Status Banner */}
        {!canAddNotes && (
          <div className="mb-4 p-3 bg-yellow-50 dark:bg-yellow-950 border border-yellow-200 dark:border-yellow-800 rounded-lg flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-yellow-600 mt-0.5 flex-shrink-0" />
            <div className="text-sm">
              <p className="font-medium text-yellow-800 dark:text-yellow-200">View-Only Mode</p>
              <p className="text-yellow-700 dark:text-yellow-300 text-xs">
                You can only add notes during your shift window (1hr before to 1hr after your shift).
              </p>
            </div>
          </div>
        )}

        {/* Shift Records with Notes */}
        {logsData && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-medium text-muted-foreground">
                {logsData.shift_name} Shift - {logsData.date}
              </h4>
              <Badge variant="outline" className="text-xs">
                {logsData.total_records} Employee{logsData.total_records !== 1 ? "s" : ""}
              </Badge>
            </div>
            
            {logsData.shift_records && logsData.shift_records.length > 0 ? (
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {logsData.shift_records.map((record) => (
                  <ShiftRecordItem 
                    key={record.id} 
                    record={record} 
                    isAdmin={isAdmin}
                    onDeleteNote={handleDeleteNote}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-6 text-muted-foreground text-sm">
                No employees on this shift
              </div>
            )}

            {/* Admin Notes Section */}
            {logsData.admin_notes && logsData.admin_notes.length > 0 && (
              <div className="mt-4 pt-4 border-t">
                <h4 className="text-sm font-medium text-muted-foreground mb-2">Admin Notes</h4>
                <div className="space-y-2">
                  {logsData.admin_notes.map((note) => (
                    <div 
                      key={note.id} 
                      className={`p-3 rounded-lg border ${getThemeClasses(note.color_theme)}`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary" className="text-xs">ADMIN</Badge>
                          <span className="text-xs text-muted-foreground">
                            {note.display_name || note.user_name} • {new Date(note.created_at).toLocaleTimeString()}
                          </span>
                        </div>
                        {isAdmin && (
                          <Button 
                            size="sm" 
                            variant="ghost" 
                            className="text-destructive hover:text-destructive h-5 px-1"
                            onClick={() => handleDeleteNote(note.id)}
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        )}
                      </div>
                      {note.title && <h5 className="font-medium text-sm">{note.title}</h5>}
                      <p className="text-sm whitespace-pre-wrap">{note.body}</p>
                      {note.attachment_url && (
                        <a 
                          href={`${BACKEND_URL}${note.attachment_url}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-1"
                        >
                          <Paperclip className="w-3 h-3" />
                          {note.attachment_name || "Attachment"}
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>

      {/* History Dialog */}
      <Dialog open={historyDialog} onOpenChange={setHistoryDialog}>
        <DialogContent className="max-w-[95vw] sm:max-w-3xl max-h-[90vh]">
          <DialogHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <DialogTitle className="flex items-center gap-2">
                  <History className="w-5 h-5" />
                  Logs History
                </DialogTitle>
                <DialogDescription>
                  Roster-driven history with employee notes
                </DialogDescription>
              </div>
              <div className="flex items-center gap-2">
                {/* Year Filter */}
                <Select value={String(selectedYear)} onValueChange={handleYearChange}>
                  <SelectTrigger className="w-[100px]" data-testid="history-year-select">
                    <Filter className="w-3 h-3 mr-1" />
                    <SelectValue placeholder="Year" />
                  </SelectTrigger>
                  <SelectContent>
                    {historyYears.map(year => (
                      <SelectItem key={year} value={String(year)}>
                        {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                
                {/* Export Button (Admin only) */}
                {isAdmin && (
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => setExportDialog(true)}
                    data-testid="export-logs-btn"
                  >
                    <Download className="w-4 h-4 sm:mr-2" />
                    <span className="hidden sm:inline">Export</span>
                  </Button>
                )}
              </div>
            </div>
          </DialogHeader>
          
          <ScrollArea className="h-[55vh] pr-4">
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              </div>
            ) : historyData?.history?.length > 0 ? (
              <div className="space-y-4">
                {historyData.history.map((dateEntry) => (
                  <div key={dateEntry.date} className="border rounded-lg overflow-hidden">
                    {/* Date Header */}
                    <div className="bg-primary/10 px-4 py-2 border-b">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4" />
                        <span className="font-semibold">{dateEntry.date}</span>
                      </div>
                    </div>
                    
                    {/* Shifts for this date */}
                    <div className="p-3 space-y-3">
                      {dateEntry.shifts.map((shift) => (
                        <div key={`${dateEntry.date}-${shift.shift_type}`}>
                          {/* Shift Header */}
                          <div className={`font-bold text-sm px-2 py-1 rounded ${
                            shift.shift_type === "M" ? "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-200" :
                            shift.shift_type === "E" ? "bg-orange-100 dark:bg-orange-900/30 text-orange-800 dark:text-orange-200" :
                            "bg-indigo-100 dark:bg-indigo-900/30 text-indigo-800 dark:text-indigo-200"
                          }`}>
                            [ {shift.shift_name} | UTC {shift.utc_window} ]
                          </div>
                          
                          {/* Employees */}
                          <div className="mt-1">
                            {shift.employees.map((emp) => (
                              <HistoryEmployeeItem
                                key={`${dateEntry.date}-${shift.shift_type}-${emp.user_id}`}
                                employee={emp}
                                isAdmin={isAdmin}
                                onDeleteNote={handleDeleteNote}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No history found for {selectedYear}
              </div>
            )}
          </ScrollArea>

          {historyData && (
            <div className="text-xs text-muted-foreground text-center pt-2 border-t">
              Showing {historyData.total_dates} date{historyData.total_dates !== 1 ? "s" : ""} for {historyData.year}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Export Dialog */}
      <Dialog open={exportDialog} onOpenChange={setExportDialog}>
        <DialogContent className="max-w-[95vw] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Download className="w-5 h-5" />
              Export Logs History
            </DialogTitle>
            <DialogDescription>
              Select a date range to export logs as a Word document
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Start Date</Label>
              <Input
                type="date"
                value={exportStartDate}
                onChange={(e) => setExportStartDate(e.target.value)}
                data-testid="export-start-date"
              />
            </div>
            <div className="space-y-2">
              <Label>End Date</Label>
              <Input
                type="date"
                value={exportEndDate}
                onChange={(e) => setExportEndDate(e.target.value)}
                data-testid="export-end-date"
              />
            </div>
          </div>
          
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => setExportDialog(false)} 
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button 
              onClick={handleExport} 
              disabled={exporting || !exportStartDate || !exportEndDate}
              className="w-full sm:w-auto"
              data-testid="export-submit-btn"
            >
              {exporting ? "Exporting..." : "Export"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
