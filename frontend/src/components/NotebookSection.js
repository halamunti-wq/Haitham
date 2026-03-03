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
import { toast } from "sonner";
import { 
  BookOpen, 
  Plus, 
  Clock, 
  User, 
  Calendar, 
  Paperclip, 
  Trash2, 
  History,
  Download,
  AlertTriangle,
  Lock,
  FileText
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

export default function NotebookSection({ user, token }) {
  const [notes, setNotes] = useState([]);
  const [todayNotes, setTodayNotes] = useState([]);
  const [access, setAccess] = useState(null);
  const [loading, setLoading] = useState(false);
  const [addNoteDialog, setAddNoteDialog] = useState(false);
  const [historyDialog, setHistoryDialog] = useState(false);
  const [noteData, setNoteData] = useState({ title: "", body: "", color_theme: "default" });
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [historyNotes, setHistoryNotes] = useState([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historySkip, setHistorySkip] = useState(0);
  const fileInputRef = useRef(null);

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  useEffect(() => {
    fetchAccess();
    fetchTodayNotes();
  }, []);

  const fetchAccess = async () => {
    try {
      const response = await axios.get(`${API}/notebook/access`, config);
      setAccess(response.data);
    } catch (error) {
      console.error("Error fetching notebook access:", error);
    }
  };

  const fetchTodayNotes = async () => {
    try {
      const response = await axios.get(`${API}/notebook/notes/today`, config);
      setTodayNotes(response.data.notes || []);
    } catch (error) {
      console.error("Error fetching today's notes:", error);
    }
  };

  const fetchHistory = async (skip = 0) => {
    setLoading(true);
    try {
      const response = await axios.get(`${API}/notebook/notes?limit=20&skip=${skip}`, config);
      setHistoryNotes(response.data.notes || []);
      setHistoryTotal(response.data.total || 0);
      setHistorySkip(skip);
    } catch (error) {
      console.error("Error fetching history:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenHistory = () => {
    fetchHistory(0);
    setHistoryDialog(true);
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteData.body.trim()) {
      toast.error("Note body is required");
      return;
    }

    setLoading(true);
    try {
      // Create note
      const response = await axios.post(`${API}/notebook/notes`, noteData, config);
      const noteId = response.data.id;

      // Upload attachment if selected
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

      toast.success("Note added successfully!");
      setAddNoteDialog(false);
      setNoteData({ title: "", body: "", color_theme: "default" });
      setAttachmentFile(null);
      fetchTodayNotes();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to add note");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteNote = async (noteId) => {
    if (!confirm("Are you sure you want to delete this note?")) return;

    setLoading(true);
    try {
      await axios.delete(`${API}/notebook/notes/${noteId}`, config);
      toast.success("Note deleted!");
      fetchTodayNotes();
      fetchHistory(historySkip);
    } catch (error) {
      toast.error("Failed to delete note");
    } finally {
      setLoading(false);
    }
  };

  const formatDateTime = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  const canAddNotes = access?.can_add_notes || access?.is_admin;
  const isAdmin = user.role === "admin";

  return (
    <Card data-testid="notebook-section">
      <CardHeader className="pb-2">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <BookOpen className="w-4 h-4 sm:w-5 sm:h-5" />
              Shift Notebook
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              {access?.is_admin 
                ? "Admin: Full access to notebook" 
                : access?.can_add_notes 
                  ? `Active for ${access?.current_shift || "your"} shift window`
                  : "View-only mode (outside your shift window)"}
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button 
              variant="outline" 
              size="sm" 
              onClick={handleOpenHistory}
              data-testid="notebook-history-btn"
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
                      Create a new shift note. Your name, shift, and time will be recorded automatically.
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
                      <Label>Note Body *</Label>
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
                      {attachmentFile && (
                        <p className="text-xs text-muted-foreground">
                          Selected: {attachmentFile.name}
                        </p>
                      )}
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

        {/* Today's Notes */}
        <div className="space-y-3">
          <h4 className="text-sm font-medium text-muted-foreground">Today's Notes ({todayNotes.length})</h4>
          
          {todayNotes.length === 0 ? (
            <div className="text-center py-6 text-muted-foreground text-sm">
              No notes for today yet
            </div>
          ) : (
            <div className="space-y-3 max-h-[400px] overflow-y-auto">
              {todayNotes.map((note) => (
                <div 
                  key={note.id} 
                  className={`p-3 rounded-lg border ${getThemeClasses(note.color_theme)}`}
                  data-testid={`note-${note.id}`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="text-xs">
                        <User className="w-3 h-3 mr-1" />
                        {note.user_name}
                      </Badge>
                      {note.shift_code && (
                        <Badge variant="secondary" className="text-xs">
                          {note.shift_code}
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground">
                        <Clock className="w-3 h-3 inline mr-1" />
                        {new Date(note.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                    {isAdmin && (
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        className="text-destructive hover:text-destructive h-6 px-2"
                        onClick={() => handleDeleteNote(note.id)}
                        data-testid={`delete-note-${note.id}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    )}
                  </div>
                  
                  {note.title && (
                    <h5 className="font-medium text-sm mb-1">{note.title}</h5>
                  )}
                  <p className="text-sm whitespace-pre-wrap">{note.body}</p>
                  
                  {note.attachment_url && (
                    <div className="mt-2">
                      <a 
                        href={`${BACKEND_URL}${note.attachment_url}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                      >
                        <Paperclip className="w-3 h-3" />
                        {note.attachment_name || "Attachment"}
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>

      {/* History Dialog */}
      <Dialog open={historyDialog} onOpenChange={setHistoryDialog}>
        <DialogContent className="max-w-[95vw] sm:max-w-2xl max-h-[90vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="w-5 h-5" />
              Note History
            </DialogTitle>
            <DialogDescription>
              Browse all notebook entries. Total: {historyTotal} notes
            </DialogDescription>
          </DialogHeader>
          
          <ScrollArea className="h-[50vh] pr-4">
            <div className="space-y-3">
              {historyNotes.map((note) => (
                <div 
                  key={note.id} 
                  className={`p-3 rounded-lg border ${getThemeClasses(note.color_theme)}`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="text-xs">
                        <User className="w-3 h-3 mr-1" />
                        {note.user_name}
                      </Badge>
                      {note.shift_code && (
                        <Badge variant="secondary" className="text-xs">
                          {note.shift_code}
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground">
                        <Calendar className="w-3 h-3 inline mr-1" />
                        {note.note_date}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        <Clock className="w-3 h-3 inline mr-1" />
                        {new Date(note.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                    {isAdmin && (
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        className="text-destructive hover:text-destructive h-6 px-2"
                        onClick={() => handleDeleteNote(note.id)}
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    )}
                  </div>
                  
                  {note.title && (
                    <h5 className="font-medium text-sm mb-1">{note.title}</h5>
                  )}
                  <p className="text-sm whitespace-pre-wrap">{note.body}</p>
                  
                  {note.attachment_url && (
                    <div className="mt-2">
                      <a 
                        href={`${BACKEND_URL}${note.attachment_url}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                      >
                        <Paperclip className="w-3 h-3" />
                        {note.attachment_name || "Attachment"}
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </ScrollArea>

          {/* Pagination */}
          {historyTotal > 20 && (
            <div className="flex justify-between items-center pt-4 border-t">
              <Button
                variant="outline"
                size="sm"
                disabled={historySkip === 0}
                onClick={() => fetchHistory(Math.max(0, historySkip - 20))}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                {historySkip + 1} - {Math.min(historySkip + 20, historyTotal)} of {historyTotal}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={historySkip + 20 >= historyTotal}
                onClick={() => fetchHistory(historySkip + 20)}
              >
                Next
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
