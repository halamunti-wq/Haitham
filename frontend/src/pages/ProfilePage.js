import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Label } from "../components/ui/label";
import { Input } from "../components/ui/input";
import { Switch } from "../components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "../components/ui/dialog";
import { toast } from "sonner";
import { ArrowLeft, Save, Lock, Upload, FileText, Trash2, Download, AlertTriangle } from "lucide-react";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

export default function ProfilePage({ user, token, onLogout }) {
  const navigate = useNavigate();
  const [preferences, setPreferences] = useState({
    notifications: true,
    theme: "light"
  });
  const [loading, setLoading] = useState(false);
  const [displayName, setDisplayName] = useState(user.display_name || "");
  const [photoDialog, setPhotoDialog] = useState(false);
  const [photoUrl, setPhotoUrl] = useState("");
  const [uploadMethod, setUploadMethod] = useState("url"); // "url" or "file"
  const [photoFile, setPhotoFile] = useState(null);
  const [passwordDialog, setPasswordDialog] = useState(false);
  const [passwordData, setPasswordData] = useState({
    old_password: "",
    new_password: "",
    confirm_password: ""
  });
  const [templateInfo, setTemplateInfo] = useState(null);
  const [templateFile, setTemplateFile] = useState(null);
  const [deleteTemplateDialog, setDeleteTemplateDialog] = useState(false);
  const templateInputRef = useRef(null);

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  useEffect(() => {
    if (user.preferences) {
      setPreferences(user.preferences);
    }
    setDisplayName(user.display_name || "");
    if (user.role === "admin") {
      fetchTemplateInfo();
    }
  }, [user]);

  const fetchTemplateInfo = async () => {
    try {
      const response = await axios.get(`${API}/admin/template/current`, config);
      setTemplateInfo(response.data);
    } catch (error) {
      console.error("Error fetching template:", error);
    }
  };

  const handleSavePreferences = async () => {
    setLoading(true);
    try {
      await axios.put(`${API}/users/preferences`, preferences, config);
      toast.success("Preferences saved!");
      
      // Apply theme immediately
      if (preferences.theme === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
      
      // Update user in localStorage so theme persists on reload
      const savedUser = localStorage.getItem('user');
      if (savedUser) {
        const updatedUser = { ...JSON.parse(savedUser), preferences };
        localStorage.setItem('user', JSON.stringify(updatedUser));
      }
    } catch (error) {
      toast.error("Failed to save preferences");
    } finally {
      setLoading(false);
    }
  };

  const handlePhotoUpload = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      let finalPhotoUrl = photoUrl;
      
      // If uploading a file, convert to base64
      if (uploadMethod === "file" && photoFile) {
        const reader = new FileReader();
        finalPhotoUrl = await new Promise((resolve, reject) => {
          reader.onload = (e) => resolve(e.target.result);
          reader.onerror = reject;
          reader.readAsDataURL(photoFile);
        });
      }
      
      await axios.put(`${API}/users/${user.id}/photo?photo_url=${encodeURIComponent(finalPhotoUrl)}`, {}, config);
      toast.success("Photo updated!");
      setPhotoDialog(false);
      setPhotoUrl("");
      setPhotoFile(null);
      window.location.reload();
    } catch (error) {
      toast.error("Failed to update photo");
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwordData.new_password !== passwordData.confirm_password) {
      toast.error("New passwords don't match!");
      return;
    }
    setLoading(true);
    try {
      await axios.put(`${API}/users/change-password`, {
        old_password: passwordData.old_password,
        new_password: passwordData.new_password
      }, config);
      toast.success("Password changed successfully!");
      setPasswordDialog(false);
      setPasswordData({ old_password: "", new_password: "", confirm_password: "" });
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to change password");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateDisplayName = async () => {
    if (!displayName.trim()) {
      toast.error("Display name cannot be empty");
      return;
    }
    setLoading(true);
    try {
      await axios.put(`${API}/users/display-name`, { display_name: displayName.trim() }, config);
      toast.success("Display name updated!");
      // Trigger a page reload or user refresh to update the display
      window.location.reload();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to update display name");
    } finally {
      setLoading(false);
    }
  };

  const handleTemplateUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      
      await axios.post(`${API}/admin/template/upload`, formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });
      
      toast.success("Template uploaded successfully!");
      fetchTemplateInfo();
      if (templateInputRef.current) templateInputRef.current.value = '';
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to upload template");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteTemplate = async () => {
    setLoading(true);
    try {
      await axios.delete(`${API}/admin/template`, config);
      toast.success("Template deleted!");
      setTemplateInfo({ has_template: false, template: null });
      setDeleteTemplateDialog(false);
    } catch (error) {
      toast.error("Failed to delete template");
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const response = await axios.get(`${API}/admin/template/download`, {
        ...config,
        responseType: 'blob'
      });
      
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', templateInfo?.template?.filename || 'template');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      toast.error("Failed to download template");
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 backdrop-blur-xl bg-background/80 border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" onClick={() => navigate('/')} data-testid="back-to-dashboard-btn">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-4xl font-bold tracking-tight mb-8">Profile Settings</h1>

        <Card className="mb-6" data-testid="user-info-card">
          <CardHeader>
            <CardTitle>User Information</CardTitle>
            <CardDescription>Your account details</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center gap-6">
              <div className="relative">
                {user.photo_url ? (
                  <img 
                    src={user.photo_url} 
                    alt="Profile" 
                    className="w-24 h-24 rounded-full object-cover border-4 border-primary"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full bg-black flex items-center justify-center text-white text-3xl font-bold">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="flex-1">
                <Dialog open={photoDialog} onOpenChange={setPhotoDialog}>
                  <DialogTrigger asChild>
                    <Button variant="outline" data-testid="upload-photo-btn">
                      <Upload className="w-4 h-4 mr-2" />
                      Upload Photo
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Upload Profile Photo</DialogTitle>
                      <DialogDescription>Choose a photo from your computer or enter a URL</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handlePhotoUpload} className="space-y-4">
                      <div className="space-y-2">
                        <Label>Upload Method</Label>
                        <select
                          className="w-full h-10 px-3 rounded-md border border-input bg-background"
                          value={uploadMethod}
                          onChange={(e) => setUploadMethod(e.target.value)}
                        >
                          <option value="file">Upload from Computer</option>
                          <option value="url">Enter URL</option>
                        </select>
                      </div>
                      
                      {uploadMethod === "file" ? (
                        <div className="space-y-2">
                          <Label>Select Photo</Label>
                          <Input
                            type="file"
                            accept="image/*"
                            onChange={(e) => setPhotoFile(e.target.files[0])}
                            required
                            data-testid="photo-file-input"
                          />
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <Label>Photo URL</Label>
                          <Input
                            placeholder="https://example.com/photo.jpg"
                            value={photoUrl}
                            onChange={(e) => setPhotoUrl(e.target.value)}
                            required
                            data-testid="photo-url-input"
                          />
                        </div>
                      )}
                      
                      <Button type="submit" className="w-full" disabled={loading} data-testid="submit-photo-btn">
                        Upload Photo
                      </Button>
                    </form>
                  </DialogContent>
                </Dialog>
              </div>
            </div>

            <div>
              <Label className="text-sm text-muted-foreground">Username</Label>
              <p className="text-lg font-semibold">{user.name}</p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm text-muted-foreground">Display Name</Label>
              <div className="flex gap-2">
                <Input
                  placeholder="Enter your display name..."
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="flex-1"
                  data-testid="display-name-input"
                />
                <Button 
                  onClick={handleUpdateDisplayName} 
                  disabled={loading || displayName === (user.display_name || "")}
                  size="sm"
                  data-testid="save-display-name-btn"
                >
                  <Save className="w-4 h-4 sm:mr-2" />
                  <span className="hidden sm:inline">Save</span>
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">This name will be shown across the system instead of your username</p>
            </div>
            <div>
              <Label className="text-sm text-muted-foreground">Email</Label>
              <p className="text-lg font-semibold">{user.email}</p>
            </div>
            <div>
              <Label className="text-sm text-muted-foreground">Role</Label>
              <p className="text-lg font-semibold">{user.role === "admin" ? "Admin" : "Employee"}</p>
            </div>
            <div>
              <Label className="text-sm text-muted-foreground">User ID</Label>
              <p className="text-sm text-muted-foreground">{user.id}</p>
            </div>
            
            <Dialog open={passwordDialog} onOpenChange={setPasswordDialog}>
              <DialogTrigger asChild>
                <Button variant="outline" data-testid="change-password-btn">
                  <Lock className="w-4 h-4 mr-2" />
                  Change Password
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Change Password</DialogTitle>
                  <DialogDescription>Enter your current and new password</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div className="space-y-2">
                    <Label>Current Password</Label>
                    <Input
                      type="password"
                      placeholder="••••••••"
                      value={passwordData.old_password}
                      onChange={(e) => setPasswordData({ ...passwordData, old_password: e.target.value })}
                      required
                      data-testid="old-password-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>New Password</Label>
                    <Input
                      type="password"
                      placeholder="••••••••"
                      value={passwordData.new_password}
                      onChange={(e) => setPasswordData({ ...passwordData, new_password: e.target.value })}
                      required
                      data-testid="new-password-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Confirm New Password</Label>
                    <Input
                      type="password"
                      placeholder="••••••••"
                      value={passwordData.confirm_password}
                      onChange={(e) => setPasswordData({ ...passwordData, confirm_password: e.target.value })}
                      required
                      data-testid="confirm-password-input"
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={loading} data-testid="submit-password-btn">
                    Change Password
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>

        <Card data-testid="preferences-card">
          <CardHeader>
            <CardTitle>Preferences</CardTitle>
            <CardDescription>Customize your experience</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="notifications">Notifications</Label>
                <p className="text-sm text-muted-foreground">Receive notifications for updates</p>
              </div>
              <Switch
                id="notifications"
                checked={preferences.notifications}
                onCheckedChange={(checked) => setPreferences({ ...preferences, notifications: checked })}
                data-testid="notifications-switch"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="theme">Theme</Label>
                <p className="text-sm text-muted-foreground">Choose your preferred theme</p>
              </div>
              <select
                id="theme"
                className="h-10 px-3 rounded-md border border-input bg-background"
                value={preferences.theme}
                onChange={(e) => setPreferences({ ...preferences, theme: e.target.value })}
                data-testid="theme-select"
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </div>

            <Button onClick={handleSavePreferences} disabled={loading} className="w-full" data-testid="save-preferences-btn">
              <Save className="w-4 h-4 mr-2" />
              Save Preferences
            </Button>
          </CardContent>
        </Card>

        {/* Admin Template Section */}
        {user.role === "admin" && (
          <Card className="mt-6" data-testid="template-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5" />
                Export Template
              </CardTitle>
              <CardDescription>
                Upload a template file to be used as the default for all system exports and reports
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {templateInfo?.has_template ? (
                <div className="p-4 bg-muted/50 rounded-lg">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <FileText className="w-10 h-10 text-primary" />
                      <div>
                        <p className="font-medium">{templateInfo.template?.filename}</p>
                        <p className="text-sm text-muted-foreground">
                          Uploaded by {templateInfo.template?.uploaded_by_name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(templateInfo.template?.uploaded_at).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={handleDownloadTemplate}
                        data-testid="download-template-btn"
                      >
                        <Download className="w-4 h-4 sm:mr-2" />
                        <span className="hidden sm:inline">Download</span>
                      </Button>
                      <Button 
                        variant="destructive" 
                        size="sm"
                        onClick={() => setDeleteTemplateDialog(true)}
                        data-testid="delete-template-btn"
                      >
                        <Trash2 className="w-4 h-4 sm:mr-2" />
                        <span className="hidden sm:inline">Delete</span>
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-6 text-muted-foreground">
                  <FileText className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>No template uploaded yet</p>
                </div>
              )}

              <div className="space-y-2">
                <Label>Upload New Template</Label>
                <Input
                  type="file"
                  ref={templateInputRef}
                  onChange={handleTemplateUpload}
                  disabled={loading}
                  data-testid="template-upload-input"
                />
                <p className="text-xs text-muted-foreground">
                  This template will be used as the default for all exported files from the system.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Delete Template Confirmation Dialog */}
        <Dialog open={deleteTemplateDialog} onOpenChange={setDeleteTemplateDialog}>
          <DialogContent className="max-w-[95vw] sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="w-5 h-5" />
                Delete Template
              </DialogTitle>
              <DialogDescription>
                Are you sure you want to delete the current template? This will affect all future exports.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button variant="outline" onClick={() => setDeleteTemplateDialog(false)} disabled={loading} className="w-full sm:w-auto">
                Cancel
              </Button>
              <Button variant="destructive" onClick={handleDeleteTemplate} disabled={loading} className="w-full sm:w-auto" data-testid="confirm-delete-template-btn">
                {loading ? "Deleting..." : "Delete Template"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}
