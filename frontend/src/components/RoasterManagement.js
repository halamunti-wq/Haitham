import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Badge } from "./ui/badge";
import { Download, Trash2, Upload, FileText, AlertTriangle, Eye, XCircle } from "lucide-react";
import { toast } from "sonner";
import RosterGrid from "./RosterGrid";
import CompensationTable from "./CompensationTable";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

export default function RoasterManagement({ user, token, workers }) {
  const [shifts, setShifts] = useState([]);
  const [roasterFiles, setRoasterFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteFileDialogOpen, setDeleteFileDialogOpen] = useState(false);
  const [fileToDelete, setFileToDelete] = useState(null);
  const fileInputRef = useRef(null);
  
  // Inline preview state
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [selectedPreviewFile, setSelectedPreviewFile] = useState(null);
  
  // Roster grid refresh trigger
  const [rosterRefreshKey, setRosterRefreshKey] = useState(0);

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };
  
  // Callback to refresh roster grid (used by CompensationTable after deduct)
  const handleRosterRefresh = () => {
    setRosterRefreshKey(prev => prev + 1);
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
      
      // Get the file as blob with proper authorization
      const response = await axios.get(`${API}/roaster/files/${fileId}`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob'
      });
      
      // Create blob URL
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const blobUrl = window.URL.createObjectURL(blob);
      
      // Create and click download link
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      
      // Use setTimeout to ensure the link is in the DOM
      setTimeout(() => {
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(blobUrl);
        toast.success(`Downloaded: ${filename}`);
      }, 0);
      
    } catch (error) {
      console.error("Download error:", error);
      toast.error("Failed to download file. Please try again.");
    }
  };

  const handlePreviewFile = (fileId, filename) => {
    // Set the selected file for inline preview
    setSelectedPreviewFile({ id: fileId, filename: filename });
    setIsPreviewOpen(true);
    toast.success(`Previewing: ${filename}`);
  };

  const closePreview = () => {
    setIsPreviewOpen(false);
    setSelectedPreviewFile(null);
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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Work Roaster</h2>
        <div className="flex gap-2 flex-wrap">
          {user.role === "admin" && (
            <>
              <Button onClick={handleDownloadPDF} variant="outline" size="sm" className="flex-1 sm:flex-none" data-testid="download-roaster-btn">
                <Download className="w-4 h-4 mr-2" />
                <span className="hidden sm:inline">Generate PDF</span>
                <span className="sm:hidden">PDF</span>
              </Button>
              <label className="flex-1 sm:flex-none">
                <input
                  type="file"
                  accept=".pdf"
                  onChange={handleFileUpload}
                  ref={fileInputRef}
                  className="hidden"
                  data-testid="upload-pdf-input"
                />
                <Button variant="outline" size="sm" disabled={uploading} onClick={() => fileInputRef.current?.click()} className="w-full" data-testid="upload-pdf-btn">
                  <Upload className="w-4 h-4 mr-2" />
                  {uploading ? "..." : <><span className="hidden sm:inline">Upload PDF</span><span className="sm:hidden">Upload</span></>}
                </Button>
              </label>
            </>
          )}
        </div>
      </div>

      {/* Uploaded PDF Files Section */}
      {displayFiles.length > 0 && (
        <Card>
          <CardHeader className="pb-2 sm:pb-4">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <FileText className="w-4 h-4 sm:w-5 sm:h-5" />
              {user.role === "admin" ? "All Roaster Documents" : "Latest Roaster Document"}
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              {user.role === "admin" 
                ? `${roasterFiles.length} PDF file(s) uploaded` 
                : "View and download the latest roaster"}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-3 sm:p-6">
            <div className="space-y-3">
              {displayFiles.map((file) => (
                <div 
                  key={file.id} 
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-3 bg-muted/50 rounded-lg gap-3"
                  data-testid={`roaster-file-${file.id}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-6 h-6 sm:w-8 sm:h-8 text-red-500 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium text-sm sm:text-base truncate">{file.filename}</p>
                      <p className="text-xs sm:text-sm text-muted-foreground">
                        {file.uploaded_by_name} • {formatFileSize(file.file_size)}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    <Button 
                      size="sm" 
                      variant={selectedPreviewFile?.id === file.id ? "default" : "outline"}
                      onClick={() => handlePreviewFile(file.id, file.filename)}
                      className="flex-1 sm:flex-none"
                      data-testid={`preview-file-${file.id}`}
                    >
                      <Eye className="w-4 h-4 sm:mr-2" />
                      <span className="hidden sm:inline">{selectedPreviewFile?.id === file.id ? "Viewing" : "Preview"}</span>
                    </Button>
                    <Button 
                      size="sm" 
                      variant="outline"
                      onClick={() => handleDownloadFile(file.id, file.filename)}
                      className="flex-1 sm:flex-none"
                      data-testid={`download-file-${file.id}`}
                    >
                      <Download className="w-4 h-4 sm:mr-2" />
                      <span className="hidden sm:inline">Download</span>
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

      {/* Inline PDF Preview */}
      {isPreviewOpen && selectedPreviewFile && (
        <Card className="border-2 border-primary">
          <CardHeader className="pb-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
                <Eye className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="truncate">Preview: {selectedPreviewFile.filename}</span>
              </CardTitle>
              <Button 
                size="sm" 
                variant="outline"
                onClick={closePreview}
                className="w-full sm:w-auto"
                data-testid="close-preview-btn"
              >
                <XCircle className="w-4 h-4 mr-2" />
                Close Preview
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-2 sm:p-6">
            <iframe
              src={`${API}/roaster/preview/${selectedPreviewFile.id}?token=${encodeURIComponent(token)}`}
              style={{ width: '100%', height: '60vh', border: '1px solid #e5e7eb', borderRadius: '8px' }}
              title={`Preview: ${selectedPreviewFile.filename}`}
            />
          </CardContent>
        </Card>
      )}

      {/* Editable Roster Grid - Wrapped for horizontal scroll */}
      <div className="roster-scroll-container">
        <RosterGrid user={user} token={token} key={`roster-${rosterRefreshKey}`} />
      </div>

      {/* Compensation Balance Table */}
      <CompensationTable user={user} token={token} onRosterRefresh={handleRosterRefresh} />

      {/* Delete File Confirmation Dialog */}
      <Dialog open={deleteFileDialogOpen} onOpenChange={setDeleteFileDialogOpen}>
        <DialogContent className="max-w-[95vw] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-5 h-5" />
              Delete File
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "<strong>{fileToDelete?.filename}</strong>"? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setDeleteFileDialogOpen(false)} disabled={loading} className="w-full sm:w-auto">
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteFile} disabled={loading} className="w-full sm:w-auto" data-testid="confirm-delete-file-btn">
              {loading ? "Deleting..." : "Delete File"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}