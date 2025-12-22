import { useState, useEffect, useRef } from "react";
import axios from "axios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "./ui/dialog";
import { Badge } from "./ui/badge";
import { Calendar, Download, Edit, Trash2, Upload, FileText, AlertTriangle, Eye } from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function RoasterManagement({ user, token, workers }) {
  const [shifts, setShifts] = useState([]);
  const [roasterFiles, setRoasterFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteFileDialogOpen, setDeleteFileDialogOpen] = useState(false);
  const [previewDialogOpen, setPreviewDialogOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewFilename, setPreviewFilename] = useState("");
  const [fileToDelete, setFileToDelete] = useState(null);
  const [editingShift, setEditingShift] = useState(null);
  const [shiftData, setShiftData] = useState({
    user_id: "",
    shift_date: "",
    start_time: "09:00",
    end_time: "17:00",
    shift_type: "morning",
    notes: ""
  });
  const fileInputRef = useRef(null);

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  useEffect(() => {
    fetchShifts();
    fetchRoasterFiles();
  }, []);

  const fetchShifts = async () => {
    try {
      const response = await axios.get(`${API}/roaster`, config);
      setShifts(response.data);
    } catch (error) {
      console.error("Error fetching roaster:", error);
    }
  };

  const fetchRoasterFiles = async () => {
    try {
      const response = await axios.get(`${API}/roaster/files`, config);
      setRoasterFiles(response.data);
    } catch (error) {
      console.error("Error fetching roaster files:", error);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      toast.error("Only PDF files are allowed");
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      await axios.post(`${API}/roaster/upload-pdf`, formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });
      toast.success("PDF uploaded successfully!");
      fetchRoasterFiles();
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to upload PDF");
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadFile = async (fileId, filename) => {
    try {
      toast.info("Preparing download...");
      const response = await axios.get(`${API}/roaster/files/${fileId}`, {
        ...config,
        responseType: 'blob'
      });
      
      const blob = new Blob([response.data], { type: 'application/pdf' });
      
      // Try to use the File System Access API for "Save As" dialog
      if (window.showSaveFilePicker) {
        try {
          const handle = await window.showSaveFilePicker({
            suggestedName: filename,
            types: [{
              description: 'PDF Files',
              accept: { 'application/pdf': ['.pdf'] }
            }]
          });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          toast.success(`Saved: ${filename}`);
          return;
        } catch (err) {
          // User cancelled or API not fully supported, fall back to regular download
          if (err.name === 'AbortError') {
            toast.info("Download cancelled");
            return;
          }
        }
      }
      
      // Fallback for browsers without File System Access API
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success(`Downloaded: ${filename}`);
    } catch (error) {
      console.error("Download error:", error);
      toast.error("Failed to download file");
    }
  };

  const handlePreviewFile = async (fileId) => {
    try {
      const file = roasterFiles.find(f => f.id === fileId);
      if (file) {
        setPreviewFilename(file.filename);
      }
      
      // Open PDF in new tab for preview (avoids Chrome blocking issues)
      const response = await axios.get(`${API}/roaster/files/${fileId}`, {
        ...config,
        responseType: 'blob'
      });
      
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      
      // Open in new tab
      window.open(url, '_blank');
      
      // Clean up after a delay
      setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 1000);
      
      toast.success(`Opened: ${file?.filename || 'PDF'}`);
    } catch (error) {
      console.error("Preview error:", error);
      toast.error("Failed to load preview");
    }
  };

  const closePreview = () => {
    setPreviewDialogOpen(false);
    if (previewUrl) {
      window.URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setPreviewFilename("");
  };

  const openDeleteFileDialog = (file) => {
    setFileToDelete(file);
    setDeleteFileDialogOpen(true);
  };

  const handleDeleteFile = async () => {
    if (!fileToDelete) return;
    setLoading(true);
    try {
      await axios.delete(`${API}/roaster/files/${fileToDelete.id}`, config);
      toast.success("File deleted!");
      setDeleteFileDialogOpen(false);
      setFileToDelete(null);
      fetchRoasterFiles();
    } catch (error) {
      toast.error("Failed to delete file");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (editingShift) {
        await axios.put(`${API}/roaster/${editingShift.id}`, shiftData, config);
        toast.success("Shift updated!");
      } else {
        await axios.post(`${API}/roaster`, shiftData, config);
        toast.success("Shift added!");
      }
      setDialogOpen(false);
      setEditingShift(null);
      setShiftData({
        user_id: "",
        shift_date: "",
        start_time: "09:00",
        end_time: "17:00",
        shift_type: "morning",
        notes: ""
      });
      fetchShifts();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to save shift");
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (shift) => {
    setEditingShift(shift);
    setShiftData({
      user_id: shift.user_id,
      shift_date: new Date(shift.shift_date).toISOString().slice(0, 16),
      start_time: shift.start_time,
      end_time: shift.end_time,
      shift_type: shift.shift_type,
      notes: shift.notes || ""
    });
    setDialogOpen(true);
  };

  const handleDelete = async (shiftId) => {
    if (!window.confirm("Are you sure you want to delete this shift?")) return;
    try {
      await axios.delete(`${API}/roaster/${shiftId}`, config);
      toast.success("Shift deleted!");
      fetchShifts();
    } catch (error) {
      toast.error("Failed to delete shift");
    }
  };

  const handleDownloadPDF = async () => {
    try {
      const response = await axios.get(`${API}/roaster/pdf`, {
        ...config,
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'roaster.pdf');
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("Roaster downloaded!");
    } catch (error) {
      toast.error("Failed to download roaster");
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString();
  };

  const formatFileSize = (bytes) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  // Get files to display based on user role
  // Workers: only see the latest file
  // Admins: see all files
  const displayFiles = user.role === "admin" 
    ? roasterFiles 
    : roasterFiles.length > 0 ? [roasterFiles[0]] : [];

  // Get the latest file for workers
  const latestFile = roasterFiles.length > 0 ? roasterFiles[0] : null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h2 className="text-2xl font-bold tracking-tight">Work Roaster</h2>
        <div className="flex gap-2 flex-wrap">
          {user.role === "admin" && (
            <>
              <Button onClick={handleDownloadPDF} variant="outline" data-testid="download-roaster-btn">
                <Download className="w-4 h-4 mr-2" />
                Generate PDF
              </Button>
              <label>
                <input
                  type="file"
                  accept=".pdf"
                  onChange={handleFileUpload}
                  ref={fileInputRef}
                  className="hidden"
                  data-testid="upload-pdf-input"
                />
                <Button variant="outline" disabled={uploading} onClick={() => fileInputRef.current?.click()} data-testid="upload-pdf-btn">
                  <Upload className="w-4 h-4 mr-2" />
                  {uploading ? "Uploading..." : "Upload PDF"}
                </Button>
              </label>
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button onClick={() => { setEditingShift(null); setShiftData({ user_id: "", shift_date: "", start_time: "09:00", end_time: "17:00", shift_type: "morning", notes: "" }); }} data-testid="add-roaster-shift-btn">
                    <Calendar className="w-4 h-4 mr-2" />
                    Add Shift
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{editingShift ? "Edit Shift" : "Add Shift"}</DialogTitle>
                    <DialogDescription>Manage roaster shifts</DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2">
                      <Label>Employee</Label>
                      <Select value={shiftData.user_id} onValueChange={(value) => setShiftData({ ...shiftData, user_id: value })}>
                        <SelectTrigger data-testid="roaster-employee-select">
                          <SelectValue placeholder="Select employee" />
                        </SelectTrigger>
                        <SelectContent>
                          {workers.map((worker) => (
                            <SelectItem key={worker.id} value={worker.id}>{worker.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Shift Date</Label>
                      <Input
                        type="datetime-local"
                        value={shiftData.shift_date}
                        onChange={(e) => setShiftData({ ...shiftData, shift_date: e.target.value })}
                        required
                        data-testid="roaster-shift-date"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Start Time</Label>
                        <Input
                          type="time"
                          value={shiftData.start_time}
                          onChange={(e) => setShiftData({ ...shiftData, start_time: e.target.value })}
                          required
                          data-testid="roaster-start-time"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>End Time</Label>
                        <Input
                          type="time"
                          value={shiftData.end_time}
                          onChange={(e) => setShiftData({ ...shiftData, end_time: e.target.value })}
                          required
                          data-testid="roaster-end-time"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Shift Type</Label>
                      <Select value={shiftData.shift_type} onValueChange={(value) => setShiftData({ ...shiftData, shift_type: value })}>
                        <SelectTrigger data-testid="roaster-shift-type">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="morning">Morning</SelectItem>
                          <SelectItem value="afternoon">Afternoon</SelectItem>
                          <SelectItem value="night">Night</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Notes (Optional)</Label>
                      <Input
                        placeholder="Additional notes"
                        value={shiftData.notes}
                        onChange={(e) => setShiftData({ ...shiftData, notes: e.target.value })}
                        data-testid="roaster-notes"
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={loading} data-testid="submit-roaster-shift-btn">
                      {editingShift ? "Update Shift" : "Add Shift"}
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            </>
          )}
        </div>
      </div>

      {/* Uploaded PDF Files Section */}
      {displayFiles.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5" />
              {user.role === "admin" ? "All Roaster Documents" : "Latest Roaster Document"}
            </CardTitle>
            <CardDescription>
              {user.role === "admin" 
                ? `${roasterFiles.length} PDF file(s) uploaded` 
                : "View and download the latest roaster"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {displayFiles.map((file) => (
                <div 
                  key={file.id} 
                  className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                  data-testid={`roaster-file-${file.id}`}
                >
                  <div className="flex items-center gap-3">
                    <FileText className="w-8 h-8 text-red-500" />
                    <div>
                      <p className="font-medium">{file.filename}</p>
                      <p className="text-sm text-muted-foreground">
                        Uploaded by {file.uploaded_by_name} • {formatFileSize(file.file_size)} • {new Date(file.uploaded_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button 
                      size="sm" 
                      variant="outline"
                      onClick={() => handlePreviewFile(file.id)}
                      data-testid={`preview-file-${file.id}`}
                    >
                      <Eye className="w-4 h-4 mr-2" />
                      Preview
                    </Button>
                    <Button 
                      size="sm" 
                      variant="outline"
                      onClick={() => handleDownloadFile(file.id, file.filename)}
                      data-testid={`download-file-${file.id}`}
                    >
                      <Download className="w-4 h-4 mr-2" />
                      Download
                    </Button>
                    {user.role === "admin" && (
                      <Button 
                        size="sm" 
                        variant="destructive"
                        onClick={() => openDeleteFileDialog(file)}
                        data-testid={`delete-file-${file.id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Shifts Section */}
      <div>
        <h3 className="text-xl font-semibold mb-4">Scheduled Shifts</h3>
        <div className="grid gap-4">
          {shifts.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No shifts scheduled
              </CardContent>
            </Card>
          ) : (
            shifts.map((shift) => (
              <Card key={shift.id} data-testid={`roaster-shift-${shift.id}`}>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle>{shift.user_name}</CardTitle>
                      <CardDescription>{formatDate(shift.shift_date)}</CardDescription>
                    </div>
                    <Badge>{shift.shift_type}</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <p className="text-sm"><strong>Time:</strong> {shift.start_time} - {shift.end_time}</p>
                    {shift.notes && <p className="text-sm text-muted-foreground">{shift.notes}</p>}
                    {user.role === "admin" && (
                      <div className="flex gap-2 mt-4">
                        <Button size="sm" variant="outline" onClick={() => handleEdit(shift)} data-testid={`edit-roaster-${shift.id}`}>
                          <Edit className="w-4 h-4 mr-2" />
                          Edit
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => handleDelete(shift.id)} data-testid={`delete-roaster-${shift.id}`}>
                          <Trash2 className="w-4 h-4 mr-2" />
                          Delete
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>

      {/* Delete File Confirmation Dialog */}
      <Dialog open={deleteFileDialogOpen} onOpenChange={setDeleteFileDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-5 h-5" />
              Delete File
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "<strong>{fileToDelete?.filename}</strong>"? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setDeleteFileDialogOpen(false)} disabled={loading}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteFile} disabled={loading} data-testid="confirm-delete-file-btn">
              {loading ? "Deleting..." : "Delete File"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* PDF Preview Dialog */}
      <Dialog open={previewDialogOpen} onOpenChange={closePreview}>
        <DialogContent className="max-w-4xl h-[80vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Eye className="w-5 h-5" />
              Preview: {previewFilename}
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 h-full min-h-[60vh]">
            {previewUrl && (
              <iframe
                src={previewUrl}
                className="w-full h-full min-h-[55vh] border rounded-md"
                title="PDF Preview"
              />
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closePreview}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}