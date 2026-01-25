import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Label } from "../components/ui/label";
import { Input } from "../components/ui/input";
import { Switch } from "../components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { toast } from "sonner";
import { ArrowLeft, Save, Lock, Upload } from "lucide-react";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

export default function ProfilePage({ user, token, onLogout }) {
  const navigate = useNavigate();
  const [preferences, setPreferences] = useState({
    notifications: true,
    theme: "light"
  });
  const [loading, setLoading] = useState(false);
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

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  useEffect(() => {
    if (user.preferences) {
      setPreferences(user.preferences);
    }
  }, [user]);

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
              <Label className="text-sm text-muted-foreground">Name</Label>
              <p className="text-lg font-semibold">{user.name}</p>
            </div>
            <div>
              <Label className="text-sm text-muted-foreground">Email</Label>
              <p className="text-lg font-semibold">{user.email}</p>
            </div>
            <div>
              <Label className="text-sm text-muted-foreground">Role</Label>
              <p className="text-lg font-semibold capitalize">{user.role}</p>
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
      </main>
    </div>
  );
}
