import { useState, useEffect } from "react";
import axios from "axios";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "../components/ui/dialog";
import { toast } from "sonner";
import { Trophy, AlertTriangle, Users, RefreshCw, Trash2, Clock, Medal } from "lucide-react";
import PrivateMessaging from "../components/PrivateMessaging";
import RoasterManagement from "../components/RoasterManagement";
import AchievementManagement from "../components/AchievementManagement";
import UserManagement from "../components/UserManagement";
import RequestsTab from "../components/RequestsTab";
import PendingRequestsCards from "../components/PendingRequestsCards";
import ActiveBroadcasts from "../components/ActiveBroadcasts";
import DashboardLayout from "../components/DashboardLayout";
import TimeDisplay from "../components/TimeDisplay";
import LogsSection from "../components/LogsSection";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

export default function AdminDashboard({ user, token, onLogout }) {
  const [users, setUsers] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [errors, setErrors] = useState([]);
  const [messages, setMessages] = useState([]);
  const [performance, setPerformance] = useState([]);
  const [employeeOfMonth, setEmployeeOfMonth] = useState(null);
  const [shiftSwaps, setShiftSwaps] = useState([]);
  const [loading, setLoading] = useState(false);
  const [onDutyData, setOnDutyData] = useState(null);
  const [performanceRanking, setPerformanceRanking] = useState(null);
  const [activeSection, setActiveSection] = useState("dashboard");

  const [errorDialog, setErrorDialog] = useState(false);
  const [errorData, setErrorData] = useState({ user_id: "", description: "", severity: "medium" });

  const [deleteTaskDialog, setDeleteTaskDialog] = useState(false);
  const [deleteErrorDialog, setDeleteErrorDialog] = useState(false);
  const [deleteMessageDialog, setDeleteMessageDialog] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [usersRes, shiftsRes, tasksRes, errorsRes, messagesRes, performanceRes, eotmRes, swapsRes, onDutyRes, rankingRes] = await Promise.all([
        axios.get(`${API}/users`, config),
        axios.get(`${API}/shifts/all`, config),
        axios.get(`${API}/tasks`, config),
        axios.get(`${API}/errors`, config),
        axios.get(`${API}/messages`, config),
        axios.get(`${API}/performance`, config),
        axios.get(`${API}/performance/employee-of-month`, config),
        axios.get(`${API}/shift-swaps`, config),
        axios.get(`${API}/shifts/on-duty`, config),
        axios.get(`${API}/performance/ranking`, config)
      ]);
      const allUsersList = usersRes.data || [];
      const workersList = allUsersList.filter(u => u.role === 'worker');
      setAllUsers(allUsersList);
      setUsers(workersList);
      setShifts(shiftsRes.data);
      setTasks(tasksRes.data);
      setErrors(errorsRes.data);
      setMessages(messagesRes.data);
      setPerformance(performanceRes.data);
      setEmployeeOfMonth(eotmRes.data);
      setShiftSwaps(swapsRes.data);
      setOnDutyData(onDutyRes.data);
      setPerformanceRanking(rankingRes.data);
    } catch (error) {
      console.error("Error fetching data:", error);
    }
  };

  const handleCreateError = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.post(`${API}/errors`, errorData, config);
      toast.success("Error recorded!");
      setErrorDialog(false);
      setErrorData({ user_id: "", description: "", severity: "medium" });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to create error");
    } finally {
      setLoading(false);
    }
  };

  const handleCalculatePerformance = async () => {
    setLoading(true);
    try {
      await axios.get(`${API}/performance/calculate`, config);
      toast.success("Performance calculated!");
      fetchData();
    } catch (error) {
      toast.error("Failed to calculate performance");
    } finally {
      setLoading(false);
    }
  };

  const openDeleteErrorDialog = (error) => {
    setItemToDelete(error);
    setDeleteErrorDialog(true);
  };

  const handleDeleteError = async () => {
    if (!itemToDelete) return;
    setLoading(true);
    try {
      await axios.delete(`${API}/errors/${itemToDelete.id}`, config);
      toast.success("Error deleted!");
      setDeleteErrorDialog(false);
      setItemToDelete(null);
      fetchData();
    } catch (error) {
      toast.error("Failed to delete error");
    } finally {
      setLoading(false);
    }
  };

  const getGradeColor = (grade) => {
    const colors = {
      A: "bg-green-500",
      B: "bg-blue-500",
      C: "bg-yellow-500",
      D: "bg-orange-500",
      F: "bg-red-500"
    };
    return colors[grade] || "bg-gray-500";
  };

  const formatDateTime = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  // Dashboard content (main overview)
  const DashboardContent = () => (
    <div className="space-y-6">
      {/* Time Display - Muscat and UTC */}
      <TimeDisplay />

      {/* Stats Grid */}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        <Card data-testid="stat-employees">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Users className="w-4 h-4" />
              Total Employees
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{users.length}</div>
          </CardContent>
        </Card>

        <Card data-testid="stat-active-shifts" className="sm:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Active Shifts ({onDutyData?.shift_name || "Loading..."})
            </CardTitle>
            {onDutyData && (
              <CardDescription>
                Muscat Time: {onDutyData.muscat_time} • {onDutyData.roster_date}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent>
            {onDutyData ? (
              <div>
                <div className="text-2xl font-bold mb-3">{onDutyData.on_duty_count} On Duty</div>
                {onDutyData.workers.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {onDutyData.workers.map((employee, idx) => (
                      <Badge key={idx} variant="secondary" className="text-sm">
                        {employee.display_name || employee.user_name} ({employee.watch_group})
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No employees on roster for this shift</p>
                )}
              </div>
            ) : (
              <p className="text-muted-foreground">Loading shift data...</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Employee of Month */}
      {employeeOfMonth && (
        <Card className="employee-of-month-card" data-testid="employee-of-month-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl sm:text-2xl">
              <Trophy className="w-5 h-5 sm:w-6 sm:h-6" />
              Employee of the Month
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6">
              <div className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center text-white text-2xl sm:text-3xl font-bold flex-shrink-0 ${getGradeColor(employeeOfMonth.grade)}`}>
                {employeeOfMonth.grade}
              </div>
              <div className="min-w-0">
                <h3 className="text-xl sm:text-2xl font-bold truncate">{employeeOfMonth.user_name}</h3>
                <p className="text-base sm:text-lg">Grade: {employeeOfMonth.grade} | Points: {employeeOfMonth.total_points?.toFixed(0) || 0}</p>
                <p className="text-sm text-muted-foreground">Errors: {employeeOfMonth.error_count} | Achievements: {employeeOfMonth.achievement_count || 0} | Attendance: {employeeOfMonth.attendance_rate.toFixed(1)}%</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Performance Ranking */}
      {performanceRanking && performanceRanking.rankings && performanceRanking.rankings.length > 0 && (
        <Card data-testid="performance-ranking-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Medal className="w-5 h-5" />
              Performance Ranking ({performanceRanking.month})
            </CardTitle>
            <CardDescription>Top performers this month</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {performanceRanking.rankings.slice(0, 5).map((worker) => (
                <div key={worker.user_id} className="flex items-center justify-between p-3 bg-secondary/50 rounded-lg gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0 ${
                      worker.rank === 1 ? 'bg-yellow-500' : 
                      worker.rank === 2 ? 'bg-gray-400' : 
                      worker.rank === 3 ? 'bg-amber-600' : 'bg-muted-foreground'
                    }`}>
                      {worker.rank}
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium truncate">{worker.user_name}</p>
                      <p className="text-xs text-muted-foreground">
                        Points: {worker.total_points?.toFixed(0) || 0} | Errors: {worker.error_count}
                      </p>
                    </div>
                  </div>
                  <Badge variant="secondary" className={getGradeColor(worker.grade) + ' text-white flex-shrink-0'}>
                    {worker.grade}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Active Broadcasts */}
      <ActiveBroadcasts token={token} />

      {/* Logs Section */}
      <LogsSection user={user} token={token} />

      {/* Pending Requests */}
      <PendingRequestsCards user={user} token={token} onRefreshNeeded={fetchData} />
    </div>
  );

  // Errors content
  const ErrorsContent = () => (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Error Records</h2>
        <Dialog open={errorDialog} onOpenChange={setErrorDialog}>
          <DialogTrigger asChild>
            <Button data-testid="create-error-btn" className="w-full sm:w-auto">
              <AlertTriangle className="w-4 h-4 mr-2" />
              Record Error
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-[95vw] sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Record Error</DialogTitle>
              <DialogDescription>Document an error made by a worker</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateError} className="space-y-4">
              <div className="space-y-2">
                <Label>Worker</Label>
                <Select value={errorData.user_id} onValueChange={(value) => setErrorData({ ...errorData, user_id: value })}>
                  <SelectTrigger data-testid="error-worker-select">
                    <SelectValue placeholder="Select worker" />
                  </SelectTrigger>
                  <SelectContent>
                    {users.map((worker) => (
                      <SelectItem key={worker.id} value={worker.id}>{worker.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Severity</Label>
                <Select value={errorData.severity} onValueChange={(value) => setErrorData({ ...errorData, severity: value })}>
                  <SelectTrigger data-testid="error-severity-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea
                  placeholder="Describe the error"
                  value={errorData.description}
                  onChange={(e) => setErrorData({ ...errorData, description: e.target.value })}
                  required
                  data-testid="error-description-input"
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading} data-testid="submit-error-btn">
                Record Error
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      <div className="grid gap-4">
        {errors.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-muted-foreground">
              No error records yet
            </CardContent>
          </Card>
        ) : (
          errors.map((error) => (
            <Card key={error.id} className="border-l-4" style={{ borderLeftColor: error.severity === 'high' ? '#ef4444' : error.severity === 'medium' ? '#f59e0b' : '#3b82f6' }} data-testid={`error-${error.id}`}>
              <CardHeader className="pb-2">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-lg truncate">{error.user_name}</CardTitle>
                    <CardDescription className="text-xs sm:text-sm">By {error.admin_name} on {formatDateTime(error.created_at)}</CardDescription>
                  </div>
                  <Badge variant={error.severity === 'high' ? 'destructive' : 'secondary'} className="self-start">
                    {error.severity}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm mb-4">{error.description}</p>
                <Button size="sm" variant="destructive" onClick={() => openDeleteErrorDialog(error)} data-testid={`delete-error-${error.id}`}>
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete
                </Button>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );

  // Performance content
  const PerformanceContent = () => (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Worker Performance</h2>
        <Button onClick={handleCalculatePerformance} disabled={loading} data-testid="calculate-performance-btn" className="w-full sm:w-auto">
          <RefreshCw className="w-4 h-4 mr-2" />
          Calculate Performance
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {performance.map((perf) => (
          <Card key={perf.user_id} data-testid={`performance-${perf.user_id}`}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="truncate">{perf.user_name}</CardTitle>
                <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white text-xl font-bold flex-shrink-0 grade-badge ${getGradeColor(perf.grade)}`}>
                  {perf.grade}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Grade:</span>
                  <span className="font-semibold">{perf.grade}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Points:</span>
                  <span className="font-semibold">{perf.total_points?.toFixed(0) || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Errors:</span>
                  <span className="font-semibold">{perf.error_count}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Achievements:</span>
                  <span className="font-semibold">{perf.achievement_count || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Attendance:</span>
                  <span className="font-semibold">{perf.attendance_rate.toFixed(1)}%</span>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );

  // Render the active section content
  const renderContent = () => {
    switch (activeSection) {
      case "dashboard":
        return <DashboardContent />;
      case "users":
        return <UserManagement token={token} users={allUsers} onUpdate={fetchData} />;
      case "errors":
        return <ErrorsContent />;
      case "private":
        return <PrivateMessaging user={user} token={token} workers={allUsers} />;
      case "roaster":
        return <RoasterManagement user={user} token={token} workers={users} />;
      case "requests":
        return <RequestsTab user={user} token={token} onRosterRefresh={fetchData} />;
      case "achievements":
        return <AchievementManagement user={user} token={token} />;
      case "performance":
        return <PerformanceContent />;
      default:
        return <DashboardContent />;
    }
  };

  return (
    <DashboardLayout
      user={user}
      onLogout={onLogout}
      onRefresh={fetchData}
      activeSection={activeSection}
      setActiveSection={setActiveSection}
    >
      {renderContent()}

      {/* Delete Error Confirmation Dialog */}
      <Dialog open={deleteErrorDialog} onOpenChange={setDeleteErrorDialog}>
        <DialogContent className="max-w-[95vw] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-5 h-5" />
              Delete Error Record
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this error record for <strong>{itemToDelete?.user_name}</strong>? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setDeleteErrorDialog(false)} disabled={loading} className="w-full sm:w-auto">
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteError} disabled={loading} data-testid="confirm-delete-error-btn" className="w-full sm:w-auto">
              {loading ? "Deleting..." : "Delete Error"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
