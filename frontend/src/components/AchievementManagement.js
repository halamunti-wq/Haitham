import { useState, useEffect } from "react";
import axios from "axios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Badge } from "./ui/badge";
import { Award, CheckCircle, XCircle } from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

export default function AchievementManagement({ user, token }) {
  const [achievements, setAchievements] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [achievementData, setAchievementData] = useState({
    title: "",
    description: "",
    category: "excellence",
    importance: "medium"
  });

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  useEffect(() => {
    fetchAchievements();
  }, []);

  const fetchAchievements = async () => {
    try {
      const response = await axios.get(`${API}/achievements`, config);
      setAchievements(response.data);
    } catch (error) {
      console.error("Error fetching achievements:", error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.post(`${API}/achievements`, achievementData, config);
      toast.success("Achievement submitted!");
      setDialogOpen(false);
      setAchievementData({
        title: "",
        description: "",
        category: "excellence",
        importance: "medium"
      });
      fetchAchievements();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to submit achievement");
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (achievementId, status, notes = "") => {
    try {
      await axios.put(`${API}/achievements/${achievementId}/approve`, { status, admin_notes: notes }, config);
      toast.success(`Achievement ${status}!`);
      fetchAchievements();
    } catch (error) {
      toast.error("Failed to update achievement");
    }
  };

  const formatDateTime = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  const getCategoryColor = (category) => {
    const colors = {
      excellence: "bg-purple-500",
      safety: "bg-green-500",
      teamwork: "bg-blue-500",
      innovation: "bg-orange-500"
    };
    return colors[category] || "bg-gray-500";
  };

  const getImportanceBadge = (importance) => {
    const variants = {
      low: "secondary",
      medium: "default",
      high: "destructive"
    };
    return variants[importance] || "secondary";
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold tracking-tight">Achievements</h2>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button data-testid="add-achievement-btn">
              <Award className="w-4 h-4 mr-2" />
              Add Achievement
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Achievement</DialogTitle>
              <DialogDescription>
                {user.role === "admin" ? "Create a pre-approved achievement" : "Submit an achievement for approval"}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label>Title</Label>
                <Input
                  placeholder="Achievement title"
                  value={achievementData.title}
                  onChange={(e) => setAchievementData({ ...achievementData, title: e.target.value })}
                  required
                  data-testid="achievement-title-input"
                />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea
                  placeholder="Describe the achievement"
                  value={achievementData.description}
                  onChange={(e) => setAchievementData({ ...achievementData, description: e.target.value })}
                  required
                  data-testid="achievement-description-input"
                />
              </div>
              <div className="space-y-2">
                <Label>Category</Label>
                <Select value={achievementData.category} onValueChange={(value) => setAchievementData({ ...achievementData, category: value })}>
                  <SelectTrigger data-testid="achievement-category-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="excellence">Excellence</SelectItem>
                    <SelectItem value="safety">Safety</SelectItem>
                    <SelectItem value="teamwork">Teamwork</SelectItem>
                    <SelectItem value="innovation">Innovation</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Importance</Label>
                <Select value={achievementData.importance} onValueChange={(value) => setAchievementData({ ...achievementData, importance: value })}>
                  <SelectTrigger data-testid="achievement-importance-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" className="w-full" disabled={loading} data-testid="submit-achievement-btn">
                Submit Achievement
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {user.role === "admin" && (
        <div>
          <h3 className="text-lg font-semibold mb-3">Pending Approvals</h3>
          <div className="grid gap-4 mb-8">
            {achievements.filter(a => a.status === "pending").length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center text-muted-foreground">
                  No pending achievements
                </CardContent>
              </Card>
            ) : (
              achievements.filter(a => a.status === "pending").map((achievement) => (
                <Card key={achievement.id} className="border-l-4 border-yellow-500" data-testid={`achievement-pending-${achievement.id}`}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle>{achievement.title}</CardTitle>
                        <CardDescription>By {achievement.user_name} on {formatDateTime(achievement.created_at)}</CardDescription>
                      </div>
                      <div className="flex gap-2">
                        <Badge variant={getImportanceBadge(achievement.importance)}>{achievement.importance}</Badge>
                        <Badge className={getCategoryColor(achievement.category)}>{achievement.category}</Badge>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm mb-4">{achievement.description}</p>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => handleApprove(achievement.id, "approved")} data-testid={`approve-achievement-${achievement.id}`}>
                        <CheckCircle className="w-4 h-4 mr-2" />
                        Approve
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => handleApprove(achievement.id, "rejected")} data-testid={`reject-achievement-${achievement.id}`}>
                        <XCircle className="w-4 h-4 mr-2" />
                        Reject
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      <div>
        <h3 className="text-lg font-semibold mb-3">Approved Achievements</h3>
        <div className="grid gap-4">
          {achievements.filter(a => a.status === "approved").length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No achievements yet
              </CardContent>
            </Card>
          ) : (
            achievements.filter(a => a.status === "approved").map((achievement) => (
              <Card key={achievement.id} className="border-l-4 border-green-500" data-testid={`achievement-${achievement.id}`}>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        <Award className="w-5 h-5 text-green-500" />
                        {achievement.title}
                      </CardTitle>
                      <CardDescription>By {achievement.user_name} on {formatDateTime(achievement.created_at)}</CardDescription>
                    </div>
                    <div className="flex gap-2">
                      <Badge variant={getImportanceBadge(achievement.importance)}>{achievement.importance}</Badge>
                      <Badge className={getCategoryColor(achievement.category)}>{achievement.category}</Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm">{achievement.description}</p>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
}