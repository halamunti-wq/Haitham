import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { toast } from "sonner";
import { Clock, CheckCircle, AlertCircle, MessageSquare, Trophy, UserCircle, LogOut, RefreshCw, Calendar, Medal } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import PrivateMessaging from "../components/PrivateMessaging";
import RoasterManagement from "../components/RoasterManagement";
import AchievementManagement from "../components/AchievementManagement";
import EmployeeBroadcasts from "../components/EmployeeBroadcasts";
import ShiftSwapManagement from "../components/ShiftSwapManagement";
import RequestsTab from "../components/RequestsTab";
import PendingRequestsCards from "../components/PendingRequestsCards";
import ActiveBroadcasts from "../components/ActiveBroadcasts";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

export default function WorkerDashboard({ user, token, onLogout }) {
  const navigate = useNavigate();
  const [activeShift, setActiveShift] = useState(null);
  const [shifts, setShifts] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [messages, setMessages] = useState([]);
  const [errors, setErrors] = useState([]);
  const [performance, setPerformance] = useState(null);
  const [shiftSwaps, setShiftSwaps] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [allUsers, setAllUsers] = useState([]); // All users for private messaging
  const [loading, setLoading] = useState(false);
  const [onDutyData, setOnDutyData] = useState(null);
  const [performanceRanking, setPerformanceRanking] = useState(null);
  const [swapDialog, setSwapDialog] = useState(false);
  const [swapData, setSwapData] = useState({ target_id: "", shift_date: "", reason: "" });

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [activeShiftRes, shiftsRes, tasksRes, messagesRes, errorsRes, performanceRes, swapsRes, workersRes, allUsersRes, onDutyRes, rankingRes] = await Promise.all([
        axios.get(`${API}/shifts/active`, config),
        axios.get(`${API}/shifts/my-shifts`, config),
        axios.get(`${API}/tasks/my-tasks`, config),
        axios.get(`${API}/messages`, config),
        axios.get(`${API}/errors/user/${user.id}`, config),
        axios.get(`${API}/performance`, config),
        axios.get(`${API}/shift-swaps`, config),
        axios.get(`${API}/users/workers`, config).catch(() => ({ data: [] })), // Workers for swap dropdown
        axios.get(`${API}/users/all`, config).catch(() => ({ data: [] })), // All users for messaging
        axios.get(`${API}/shifts/on-duty`, config),
        axios.get(`${API}/performance/ranking`, config)
      ]);
      setActiveShift(activeShiftRes.data);
      setShifts(shiftsRes.data);
      setTasks(tasksRes.data);
      setMessages(messagesRes.data);
      setErrors(errorsRes.data);
      setPerformance(performanceRes.data[0] || null);
      setShiftSwaps(swapsRes.data);
      setWorkers(workersRes.data || []);
      setAllUsers(allUsersRes.data || []);
      setOnDutyData(onDutyRes.data);
      setPerformanceRanking(rankingRes.data);
    } catch (error) {
      console.error("Error fetching data:", error);
    }
  };

  const handleClockIn = async () => {
    setLoading(true);
    try {
      await axios.post(`${API}/shifts/clock-in`, {}, config);
      toast.success("Clocked in successfully!");
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to clock in");
    } finally {
      setLoading(false);
    }
  };

  const handleClockOut = async () => {
    setLoading(true);
    try {
      await axios.post(`${API}/shifts/clock-out`, {}, config);
      toast.success("Clocked out successfully!");
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to clock out");
    } finally {
      setLoading(false);
    }
  };

  const handleTaskUpdate = async (taskId, status) => {
    try {
      await axios.put(`${API}/tasks/${taskId}`, { status }, config);
      toast.success("Task updated!");
      fetchData();
    } catch (error) {
      toast.error("Failed to update task");
    }
  };

  const handleShiftSwapRequest = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.post(`${API}/shift-swaps`, swapData, config);
      toast.success("Shift swap request submitted!");
      setSwapDialog(false);
      setSwapData({ target_id: "", shift_date: "", reason: "" });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to request shift swap");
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

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 backdrop-blur-xl bg-background/80 border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <img 
              src="https://images.unsplash.com/photo-1729830375022-b0248100c501?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2Nzh8MHwxfHNlYXJjaHwyfHxtb2Rlcm4lMjBtaW5pbWFsaXN0JTIwY29tcGFueSUyMGxvZ28lMjBnZW9tZXRyaWN8ZW58MHx8fHwxNzY1NzgzMjMwfDA&ixlib=rb-4.1.0&q=85"
              alt="Company Logo"
              className="w-12 h-12 rounded-full object-cover"
              data-testid="dashboard-logo"
            />
            <div>
              <h1 className="text-2xl font-bold tracking-tight">ShiftFlow</h1>
              <p className="text-sm text-muted-foreground">Welcome, {user.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" onClick={fetchData} data-testid="refresh-btn">
              <RefreshCw className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => navigate('/profile')} data-testid="profile-btn">
              <UserCircle className="w-4 h-4 mr-2" />
              Profile
            </Button>
            <Button variant="ghost" size="sm" onClick={onLogout} data-testid="logout-btn">
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 mb-8">
          {/* Active Shifts Card */}
          <Card className="md:col-span-2 lg:col-span-2" data-testid="active-shifts-card">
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
                      {onDutyData.workers.map((worker, idx) => (
                        <Badge key={idx} variant={worker.user_id === user.id ? "default" : "secondary"} className="text-sm">
                          {worker.user_name} ({worker.watch_group})
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No workers on roster for this shift</p>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground">Loading shift data...</p>
              )}
            </CardContent>
          </Card>

          {performance && (
            <Card className="border-l-4" style={{ borderLeftColor: performance.grade === 'A' ? '#22c55e' : '#3b82f6' }} data-testid="performance-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Trophy className="w-5 h-5" />
                  Your Performance
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="text-3xl font-bold">{performance.grade}</p>
                    <p className="text-sm text-muted-foreground">Current Grade</p>
                  </div>
                  <div className={`w-16 h-16 rounded-full flex items-center justify-center text-white text-2xl font-bold grade-badge ${getGradeColor(performance.grade)}`}>
                    {performance.grade}
                  </div>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total Points:</span>
                    <span className="font-semibold">{performance.total_points?.toFixed(0) || 0}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Errors:</span>
                    <span className="font-semibold">{performance.error_count}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Achievements:</span>
                    <span className="font-semibold">{performance.achievement_count || 0}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Attendance:</span>
                    <span className="font-semibold">{performance.attendance_rate.toFixed(1)}%</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Performance Ranking Section */}
        {performanceRanking && performanceRanking.rankings && performanceRanking.rankings.length > 0 && (
          <Card className="mb-8" data-testid="performance-ranking-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Medal className="w-5 h-5" />
                Performance Ranking ({performanceRanking.month})
              </CardTitle>
              <CardDescription>See where you stand this month</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {performanceRanking.rankings.slice(0, 5).map((worker) => (
                  <div key={worker.user_id} className={`flex items-center justify-between p-3 rounded-lg ${worker.user_id === user.id ? 'bg-primary/10 border border-primary' : 'bg-secondary/50'}`}>
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-sm ${
                        worker.rank === 1 ? 'bg-yellow-500' : 
                        worker.rank === 2 ? 'bg-gray-400' : 
                        worker.rank === 3 ? 'bg-amber-600' : 'bg-muted-foreground'
                      }`}>
                        {worker.rank}
                      </div>
                      <div>
                        <p className="font-medium">{worker.user_name} {worker.user_id === user.id && "(You)"}</p>
                        <p className="text-xs text-muted-foreground">
                          Points: {worker.total_points?.toFixed(0) || 0} | Errors: {worker.error_count} | Awards: {worker.achievement_count}
                        </p>
                      </div>
                    </div>
                    <Badge variant={worker.grade === 'A' ? 'default' : 'secondary'} className={getGradeColor(worker.grade) + ' text-white'}>
                      {worker.grade}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Active Broadcasts Section */}
        <ActiveBroadcasts token={token} />

        {/* Pending Requests Section */}
        <PendingRequestsCards user={user} token={token} />

        <Tabs defaultValue="tasks" className="w-full">
          <TabsList className="grid w-full grid-cols-4 lg:grid-cols-8">
            <TabsTrigger value="tasks" data-testid="tasks-tab">Tasks</TabsTrigger>
            <TabsTrigger value="messages" data-testid="messages-tab">Messages</TabsTrigger>
            <TabsTrigger value="private" data-testid="private-tab">Private</TabsTrigger>
            <TabsTrigger value="roaster" data-testid="roaster-tab">Roaster</TabsTrigger>
            <TabsTrigger value="shifts" data-testid="shifts-tab">My Shifts</TabsTrigger>
            <TabsTrigger value="swaps" data-testid="swaps-tab">Swaps</TabsTrigger>
            <TabsTrigger value="broadcasts" data-testid="broadcasts-tab">Requests</TabsTrigger>
            <TabsTrigger value="achievements" data-testid="achievements-tab">Awards</TabsTrigger>
          </TabsList>

          <TabsContent value="tasks" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold tracking-tight">My Tasks</h2>
            </div>
            <div className="grid gap-4">
              {tasks.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center text-muted-foreground">
                    No tasks assigned
                  </CardContent>
                </Card>
              ) : (
                tasks.map((task) => (
                  <Card key={task.id} className="task-item" data-testid={`task-item-${task.id}`}>
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle>{task.title}</CardTitle>
                          <CardDescription>{task.description}</CardDescription>
                        </div>
                        <Badge variant={task.status === 'completed' ? 'default' : 'secondary'}>
                          {task.status}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      {task.due_date && (
                        <p className="text-sm text-muted-foreground mb-4">
                          Due: {formatDateTime(task.due_date)}
                        </p>
                      )}
                      {task.status !== 'completed' && (
                        <div className="flex gap-2">
                          <Button 
                            size="sm" 
                            onClick={() => handleTaskUpdate(task.id, 'in_progress')}
                            disabled={task.status === 'in_progress'}
                            data-testid={`task-progress-btn-${task.id}`}
                          >
                            Start
                          </Button>
                          <Button 
                            size="sm" 
                            variant="outline" 
                            onClick={() => handleTaskUpdate(task.id, 'completed')}
                            data-testid={`task-complete-btn-${task.id}`}
                          >
                            <CheckCircle className="w-4 h-4 mr-2" />
                            Complete
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="messages" className="space-y-4">
            <h2 className="text-2xl font-bold tracking-tight">Admin Messages</h2>
            <div className="grid gap-4">
              {messages.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center text-muted-foreground">
                    No messages yet
                  </CardContent>
                </Card>
              ) : (
                messages.map((message) => (
                  <Card key={message.id} data-testid={`message-${message.id}`}>
                    <CardHeader>
                      <div className="flex items-center gap-2">
                        <MessageSquare className="w-5 h-5 text-primary" />
                        <CardTitle className="text-lg">From {message.from_admin_name}</CardTitle>
                      </div>
                      <CardDescription>{formatDateTime(message.broadcast_time)}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="leading-relaxed">{message.content}</p>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="shifts" className="space-y-4">
            <h2 className="text-2xl font-bold tracking-tight">Shift History</h2>
            <div className="grid gap-4">
              {shifts.map((shift) => (
                <Card key={shift.id} data-testid={`shift-${shift.id}`}>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-semibold">Clock In: {formatDateTime(shift.clock_in)}</p>
                        {shift.clock_out && (
                          <p className="text-sm text-muted-foreground">Clock Out: {formatDateTime(shift.clock_out)}</p>
                        )}
                      </div>
                      <Badge variant={shift.status === 'completed' ? 'default' : 'secondary'}>
                        {shift.status}
                      </Badge>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="swaps" className="space-y-4">
            <ShiftSwapManagement user={user} token={token} workers={workers} onUpdate={fetchData} />
          </TabsContent>

          <TabsContent value="private" className="space-y-4">
            <PrivateMessaging user={user} token={token} workers={allUsers} />
          </TabsContent>

          <TabsContent value="roaster" className="space-y-4">
            <RoasterManagement user={user} token={token} workers={workers} />
          </TabsContent>

          <TabsContent value="broadcasts" className="space-y-4">
            <RequestsTab user={user} token={token} />
          </TabsContent>

          <TabsContent value="achievements" className="space-y-4">
            <AchievementManagement user={user} token={token} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}