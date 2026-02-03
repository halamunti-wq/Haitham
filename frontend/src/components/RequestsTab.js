import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Badge } from "./ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Label } from "./ui/label";
import { Checkbox } from "./ui/checkbox";
import { 
  Loader2, Megaphone, ArrowLeftRight, Calendar, ClipboardList, 
  Search, Filter, Trash2, Check, X, Edit, RefreshCw, ChevronDown, ChevronUp
} from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

// Theme colors for request types
const REQUEST_THEMES = {
  BROADCAST: { bg: "bg-yellow-50", border: "border-yellow-300", badge: "bg-yellow-200 text-yellow-800", icon: Megaphone },
  SWAP: { bg: "bg-green-50", border: "border-green-300", badge: "bg-green-200 text-green-800", icon: ArrowLeftRight },
  COMPENSATE: { bg: "bg-blue-50", border: "border-blue-300", badge: "bg-blue-200 text-blue-800", icon: Calendar },
  TASK: { bg: "bg-red-50", border: "border-red-300", badge: "bg-red-200 text-red-800", icon: ClipboardList }
};

const STATUS_BADGES = {
  PENDING_TARGET: { label: "Pending Target", color: "bg-orange-200 text-orange-800" },
  PENDING_ADMIN: { label: "Pending Admin", color: "bg-purple-200 text-purple-800" },
  PENDING_WORKER: { label: "Pending Worker", color: "bg-orange-200 text-orange-800" },
  PROCESSING: { label: "Processing", color: "bg-blue-200 text-blue-800" },
  COMPLETED: { label: "Completed", color: "bg-green-200 text-green-800" },
  REJECTED: { label: "Rejected", color: "bg-red-200 text-red-800" },
  CANCELED: { label: "Canceled", color: "bg-gray-200 text-gray-800" },
  DEACTIVATED: { label: "Deactivated", color: "bg-gray-200 text-gray-800" }
};

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function RequestsTab({ user, token, onRosterRefresh }) {
  const [loading, setLoading] = useState(false);
  const [requests, setRequests] = useState([]);
  const [workers, setWorkers] = useState([]);
  
  // Filters
  const [filterType, setFilterType] = useState("Total");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchUsername, setSearchUsername] = useState("");
  
  // Dialog states
  const [broadcastDialog, setBroadcastDialog] = useState(false);
  const [swapDialog, setSwapDialog] = useState(false);
  const [compensateDialog, setCompensateDialog] = useState(false);
  const [taskDialog, setTaskDialog] = useState(false);
  
  // Action dialog
  const [actionDialog, setActionDialog] = useState(false);
  const [actionRequest, setActionRequest] = useState(null);
  const [actionType, setActionType] = useState("");
  const [actionReason, setActionReason] = useState("");
  const [actionComment, setActionComment] = useState("");
  const [editedPayload, setEditedPayload] = useState(null);
  
  // Form states
  const [broadcastForm, setBroadcastForm] = useState({ title: "", start_date: "", end_date: "", body: "" });
  const [swapForm, setSwapForm] = useState({ 
    my_month: 1, // Default to January which has roster data
    my_date: "", 
    my_shift: "", 
    target_user_id: "", 
    target_month: 1,
    target_date: "", 
    target_shift: "" 
  });
  const [compensateForm, setCompensateForm] = useState({ dates: [], selectedMonth: 1 }); // Default to January
  const [taskForm, setTaskForm] = useState({ worker_user_id: "", title: "", description: "", due_date: "" });
  
  // Roster data for swap/compensate
  const [myRoster, setMyRoster] = useState({});
  const [targetRoster, setTargetRoster] = useState({});
  const [swapMyRoster, setSwapMyRoster] = useState({});
  const [swapTargetRoster, setSwapTargetRoster] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [workerSearch, setWorkerSearch] = useState("");
  
  const isAdmin = user.role === "admin";
  const currentYear = new Date().getFullYear();
  
  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  // Fetch requests
  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      let url = `${API}/requests?`;
      if (filterType !== "Total") url += `type=${filterType}&`;
      if (searchQuery) url += `q=${encodeURIComponent(searchQuery)}&`;
      if (searchUsername && isAdmin) url += `username=${encodeURIComponent(searchUsername)}&`;
      
      const response = await axios.get(url, config);
      setRequests(response.data.requests || []);
    } catch (error) {
      console.error("Error fetching requests:", error);
      toast.error("Failed to load requests");
    } finally {
      setLoading(false);
    }
  }, [token, filterType, searchQuery, searchUsername, isAdmin]);

  // Fetch workers
  const fetchWorkers = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/users/workers`, config);
      // API returns array directly, not wrapped in {workers: []}
      const workersData = Array.isArray(response.data) ? response.data : (response.data.workers || []);
      setWorkers(workersData);
    } catch (error) {
      console.error("Error fetching workers:", error);
    }
  }, [token]);

  // Fetch roster for a user/month - returns shifts object
  const fetchRoster = async (userId, year, month) => {
    try {
      const response = await axios.get(`${API}/roster-grid/${year}/${month}`, config);
      // Handle both array and object responses
      const data = response.data;
      if (data.roster_data) {
        const userData = data.roster_data.find(r => r.user_id === userId);
        return userData?.shifts || {};
      } else if (Array.isArray(data)) {
        const userData = data.find(r => r.user_id === userId);
        return userData?.shifts || {};
      }
      return {};
    } catch (error) {
      console.error("Error fetching roster:", error);
      return {};
    }
  };

  useEffect(() => {
    fetchRequests();
    fetchWorkers();
  }, [fetchRequests, fetchWorkers]);

  // Load my roster when compensate dialog opens
  useEffect(() => {
    if (compensateDialog && !isAdmin) {
      const loadMyRoster = async () => {
        const shifts = await fetchRoster(user.id, currentYear, compensateForm.selectedMonth);
        setMyRoster(shifts);
      };
      loadMyRoster();
    }
  }, [compensateDialog, compensateForm.selectedMonth, user.id, currentYear, isAdmin]);

  // Load my roster when swap dialog opens or month changes
  useEffect(() => {
    if (swapDialog && !isAdmin) {
      const loadMyRoster = async () => {
        const shifts = await fetchRoster(user.id, currentYear, swapForm.my_month);
        setSwapMyRoster(shifts);
      };
      loadMyRoster();
    }
  }, [swapDialog, swapForm.my_month, user.id, currentYear, isAdmin]);

  // Load target roster when swap target user or month changes
  useEffect(() => {
    if (swapDialog && swapForm.target_user_id) {
      const loadTargetRoster = async () => {
        const shifts = await fetchRoster(swapForm.target_user_id, currentYear, swapForm.target_month);
        setSwapTargetRoster(shifts);
      };
      loadTargetRoster();
    }
  }, [swapDialog, swapForm.target_user_id, swapForm.target_month, currentYear]);

  // Create request handlers
  const handleCreateBroadcast = async () => {
    if (!broadcastForm.title || !broadcastForm.start_date || !broadcastForm.end_date || !broadcastForm.body) {
      toast.error("Please fill all fields");
      return;
    }
    
    setSubmitting(true);
    try {
      await axios.post(`${API}/requests`, {
        type: "BROADCAST",
        payload: broadcastForm
      }, config);
      
      toast.success("Broadcast request created");
      setBroadcastDialog(false);
      setBroadcastForm({ title: "", start_date: "", end_date: "", body: "" });
      fetchRequests();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to create broadcast");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSwap = async () => {
    if (!swapForm.my_date || !swapForm.my_shift || !swapForm.target_user_id || !swapForm.target_date || !swapForm.target_shift) {
      toast.error("Please select your shift, target worker, and target shift");
      return;
    }
    
    setSubmitting(true);
    try {
      // Build the payload with full date strings
      const myDateStr = `${currentYear}-${String(swapForm.my_month).padStart(2, '0')}-${String(swapForm.my_date).padStart(2, '0')}`;
      const targetDateStr = `${currentYear}-${String(swapForm.target_month).padStart(2, '0')}-${String(swapForm.target_date).padStart(2, '0')}`;
      
      await axios.post(`${API}/requests`, {
        type: "SWAP",
        payload: {
          my_date: myDateStr,
          my_shift: swapForm.my_shift,
          target_user_id: swapForm.target_user_id,
          target_date: targetDateStr,
          target_shift: swapForm.target_shift
        },
        primary_target_user_id: swapForm.target_user_id
      }, config);
      
      toast.success("Swap request created - awaiting target approval");
      setSwapDialog(false);
      setSwapForm({ 
        my_month: new Date().getMonth() + 1, 
        my_date: "", 
        my_shift: "", 
        target_user_id: "", 
        target_month: new Date().getMonth() + 1,
        target_date: "", 
        target_shift: "" 
      });
      setSwapMyRoster({});
      setSwapTargetRoster({});
      fetchRequests();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to create swap request");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCompensate = async () => {
    if (compensateForm.dates.length === 0) {
      toast.error("Please select at least one date");
      return;
    }
    if (compensateForm.dates.length > 4) {
      toast.error("Maximum 4 days per request");
      return;
    }
    
    setSubmitting(true);
    try {
      await axios.post(`${API}/requests`, {
        type: "COMPENSATE",
        payload: { dates: compensateForm.dates }
      }, config);
      
      toast.success("Compensate request created - awaiting admin approval");
      setCompensateDialog(false);
      setCompensateForm({ dates: [], selectedMonth: new Date().getMonth() + 1 });
      fetchRequests();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to create compensate request");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateTask = async () => {
    if (!taskForm.worker_user_id || !taskForm.title || !taskForm.description || !taskForm.due_date) {
      toast.error("Please fill all fields");
      return;
    }
    
    setSubmitting(true);
    try {
      await axios.post(`${API}/requests`, {
        type: "TASK",
        payload: taskForm,
        primary_target_user_id: taskForm.worker_user_id
      }, config);
      
      toast.success("Task created and assigned");
      setTaskDialog(false);
      setTaskForm({ worker_user_id: "", title: "", description: "", due_date: "" });
      fetchRequests();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to create task");
    } finally {
      setSubmitting(false);
    }
  };

  // Action handlers
  const openActionDialog = (request, action) => {
    setActionRequest(request);
    setActionType(action);
    setActionReason("");
    setActionComment("");
    setEditedPayload(action === "edit_approve" ? { ...request.payload } : null);
    setActionDialog(true);
  };

  const handleAction = async () => {
    if (!actionRequest) return;
    
    setSubmitting(true);
    try {
      const body = {
        action: actionType,
        reason: actionReason || undefined,
        comment: actionComment || undefined,
        edited_payload: editedPayload || undefined
      };
      
      await axios.post(`${API}/requests/${actionRequest.id}/action`, body, config);
      
      toast.success(`Request ${actionType}d successfully`);
      setActionDialog(false);
      fetchRequests();
      
      // Refresh roster if needed
      if (onRosterRefresh && (actionType === "approve" && (actionRequest.type === "SWAP" || actionRequest.type === "COMPENSATE"))) {
        onRosterRefresh();
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || `Failed to ${actionType} request`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (requestId) => {
    if (!confirm("Delete this request from historical records?")) return;
    
    try {
      await axios.delete(`${API}/requests/${requestId}`, config);
      toast.success("Request deleted");
      fetchRequests();
    } catch (error) {
      toast.error("Failed to delete request");
    }
  };

  // Format date
  const formatDate = (dateStr) => {
    if (!dateStr) return "N/A";
    const d = new Date(dateStr);
    return d.toLocaleDateString() + " " + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Get days in month
  const getDaysInMonth = (year, month) => new Date(year, month, 0).getDate();

  // Render compensate date picker
  const renderCompensateDatePicker = () => {
    const year = currentYear;
    const month = compensateForm.selectedMonth;
    const daysInMonth = getDaysInMonth(year, month);
    
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Label>Month:</Label>
          <Select 
            value={String(month)} 
            onValueChange={(v) => setCompensateForm({ ...compensateForm, selectedMonth: parseInt(v), dates: [] })}
          >
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MONTH_NAMES.map((name, idx) => (
                <SelectItem key={idx} value={String(idx + 1)}>{name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        
        <div className="grid grid-cols-7 gap-1 text-center text-sm">
          {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(d => (
            <div key={d} className="font-medium text-muted-foreground p-1">{d}</div>
          ))}
          
          {/* Empty cells for first day offset */}
          {Array.from({ length: new Date(year, month - 1, 1).getDay() }).map((_, i) => (
            <div key={`empty-${i}`} />
          ))}
          
          {/* Day cells */}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1;
            const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const shift = myRoster[String(day)] || "";
            const isWorkingShift = ["M", "E", "N"].includes(shift);
            const isSelected = compensateForm.dates.includes(dateStr);
            const canSelect = isWorkingShift && (compensateForm.dates.length < 4 || isSelected);
            
            return (
              <button
                key={day}
                type="button"
                disabled={!isWorkingShift}
                onClick={() => {
                  if (!canSelect && !isSelected) return;
                  setCompensateForm(prev => ({
                    ...prev,
                    dates: isSelected 
                      ? prev.dates.filter(d => d !== dateStr)
                      : [...prev.dates, dateStr]
                  }));
                }}
                className={`p-2 rounded text-xs ${
                  isSelected 
                    ? "bg-blue-500 text-white" 
                    : isWorkingShift 
                      ? "bg-green-100 hover:bg-green-200 cursor-pointer" 
                      : "bg-gray-100 text-gray-400 cursor-not-allowed"
                }`}
              >
                <div>{day}</div>
                <div className="text-[10px]">{shift || "-"}</div>
              </button>
            );
          })}
        </div>
        
        <div className="text-sm text-muted-foreground">
          Selected: {compensateForm.dates.length}/4 days
          {compensateForm.dates.length > 0 && (
            <span className="ml-2">({compensateForm.dates.join(", ")})</span>
          )}
        </div>
      </div>
    );
  };

  // Render request card
  const renderRequestCard = (request) => {
    const theme = REQUEST_THEMES[request.type] || REQUEST_THEMES.BROADCAST;
    const statusBadge = STATUS_BADGES[request.status] || STATUS_BADGES.PENDING_ADMIN;
    const Icon = theme.icon;
    const payload = request.payload || {};
    
    // Determine if current user can take action
    const canApprove = (
      (request.status === "PENDING_ADMIN" && isAdmin) ||
      (request.status === "PENDING_TARGET" && request.primary_target_user_id === user.id)
    );
    const canReject = canApprove;
    const canStart = request.type === "TASK" && request.status === "PENDING_WORKER" && request.primary_target_user_id === user.id;
    const canComplete = request.type === "TASK" && request.status === "PROCESSING" && request.primary_target_user_id === user.id;
    const canDeactivate = request.type === "BROADCAST" && request.status === "COMPLETED" && isAdmin;
    
    return (
      <Card key={request.id} className={`${theme.bg} ${theme.border} border`}>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Icon className="w-5 h-5" />
              <Badge className={theme.badge}>{request.type}</Badge>
              <Badge className={statusBadge.color}>{statusBadge.label}</Badge>
            </div>
            <div className="flex items-center gap-2">
              {canApprove && (
                <Button size="sm" variant="outline" className="bg-green-100" onClick={() => openActionDialog(request, "approve")}>
                  <Check className="w-4 h-4 mr-1" /> Approve
                </Button>
              )}
              {canReject && (
                <Button size="sm" variant="outline" className="bg-red-100" onClick={() => openActionDialog(request, "reject")}>
                  <X className="w-4 h-4 mr-1" /> Reject
                </Button>
              )}
              {request.type === "BROADCAST" && request.status === "PENDING_ADMIN" && isAdmin && (
                <Button size="sm" variant="outline" onClick={() => openActionDialog(request, "edit_approve")}>
                  <Edit className="w-4 h-4 mr-1" /> Edit & Approve
                </Button>
              )}
              {canStart && (
                <Button size="sm" variant="outline" className="bg-blue-100" onClick={() => openActionDialog(request, "start")}>
                  Start Task
                </Button>
              )}
              {canComplete && (
                <Button size="sm" variant="outline" className="bg-green-100" onClick={() => openActionDialog(request, "complete")}>
                  Complete
                </Button>
              )}
              {canDeactivate && (
                <Button size="sm" variant="outline" className="bg-gray-100" onClick={() => openActionDialog(request, "deactivate")}>
                  Deactivate
                </Button>
              )}
              {isAdmin && (
                <Button size="sm" variant="ghost" className="text-red-500" onClick={() => handleDelete(request.id)}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>By: {request.created_by_username}</span>
            <span>{formatDate(request.created_at)}</span>
          </div>
          
          {/* Type-specific content */}
          {request.type === "BROADCAST" && (
            <div>
              <div className="font-medium">{payload.title}</div>
              <div className="text-xs text-muted-foreground">{payload.start_date} → {payload.end_date}</div>
              <div className="mt-1">{payload.body}</div>
            </div>
          )}
          
          {request.type === "SWAP" && (
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2 bg-white/50 rounded">
                <div className="font-medium">Requester</div>
                <div>{payload.my_date} - {payload.my_shift}</div>
              </div>
              <div className="p-2 bg-white/50 rounded">
                <div className="font-medium">Target: {payload.target_user_name}</div>
                <div>{payload.target_date} - {payload.target_shift}</div>
              </div>
            </div>
          )}
          
          {request.type === "COMPENSATE" && (
            <div>
              <div className="font-medium">Requested Days: {payload.dates?.length || 0}</div>
              <div className="text-xs">{payload.dates?.join(", ")}</div>
            </div>
          )}
          
          {request.type === "TASK" && (
            <div>
              <div className="font-medium">{payload.title}</div>
              <div className="text-xs text-muted-foreground">Assigned to: {payload.worker_user_name}</div>
              <div className="text-xs text-muted-foreground">Due: {payload.due_date}</div>
              <div className="mt-1">{payload.description}</div>
              {payload.worker_comment && (
                <div className="mt-2 p-2 bg-white/50 rounded">
                  <span className="font-medium">Worker comment:</span> {payload.worker_comment}
                </div>
              )}
            </div>
          )}
          
          {/* Rejection/deactivation reasons */}
          {request.admin_reason && (
            <div className="p-2 bg-red-100 rounded text-red-800">
              <span className="font-medium">Admin reason:</span> {request.admin_reason}
            </div>
          )}
          {request.worker_reason && (
            <div className="p-2 bg-orange-100 rounded text-orange-800">
              <span className="font-medium">Worker reason:</span> {request.worker_reason}
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      {/* New Request Section */}
      <Card>
        <CardHeader>
          <CardTitle>New Request</CardTitle>
          <CardDescription>Create a new request by selecting a type below</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {/* Broadcast - Admin + Worker */}
            <button
              onClick={() => setBroadcastDialog(true)}
              className="p-6 rounded-xl bg-yellow-100 hover:bg-yellow-200 border-2 border-yellow-300 transition-all flex flex-col items-center gap-2"
              data-testid="new-broadcast-btn"
            >
              <Megaphone className="w-10 h-10 text-yellow-700" />
              <span className="font-semibold text-yellow-800">Broadcast</span>
            </button>
            
            {/* Swap - Worker only */}
            {!isAdmin && (
              <button
                onClick={() => setSwapDialog(true)}
                className="p-6 rounded-xl bg-green-100 hover:bg-green-200 border-2 border-green-300 transition-all flex flex-col items-center gap-2"
                data-testid="new-swap-btn"
              >
                <ArrowLeftRight className="w-10 h-10 text-green-700" />
                <span className="font-semibold text-green-800">Swap</span>
              </button>
            )}
            
            {/* Compensate - Worker only */}
            {!isAdmin && (
              <button
                onClick={() => setCompensateDialog(true)}
                className="p-6 rounded-xl bg-blue-100 hover:bg-blue-200 border-2 border-blue-300 transition-all flex flex-col items-center gap-2"
                data-testid="new-compensate-btn"
              >
                <Calendar className="w-10 h-10 text-blue-700" />
                <span className="font-semibold text-blue-800">Compensate</span>
              </button>
            )}
            
            {/* Task - Admin only */}
            {isAdmin && (
              <button
                onClick={() => setTaskDialog(true)}
                className="p-6 rounded-xl bg-red-100 hover:bg-red-200 border-2 border-red-300 transition-all flex flex-col items-center gap-2"
                data-testid="new-task-btn"
              >
                <ClipboardList className="w-10 h-10 text-red-700" />
                <span className="font-semibold text-red-800">Task</span>
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Historical Requests Section */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle>Historical Requests</CardTitle>
              <CardDescription>View and manage past requests</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {/* Type filter */}
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger className="w-[130px]" data-testid="filter-type">
                  <Filter className="w-4 h-4 mr-1" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Total">All Types</SelectItem>
                  <SelectItem value="BROADCAST">Broadcast</SelectItem>
                  <SelectItem value="SWAP">Swap</SelectItem>
                  <SelectItem value="COMPENSATE">Compensate</SelectItem>
                  <SelectItem value="TASK">Task</SelectItem>
                </SelectContent>
              </Select>
              
              {/* Admin-only filters */}
              {isAdmin && (
                <>
                  <Input
                    placeholder="Search username..."
                    value={searchUsername}
                    onChange={(e) => setSearchUsername(e.target.value)}
                    className="w-[150px]"
                    data-testid="filter-username"
                  />
                  <Input
                    placeholder="Keyword search..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-[150px]"
                    data-testid="filter-keyword"
                  />
                </>
              )}
              
              <Button variant="outline" size="sm" onClick={fetchRequests} disabled={loading}>
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center p-8">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
          ) : requests.length === 0 ? (
            <div className="text-center text-muted-foreground p-8">
              No requests found
            </div>
          ) : (
            <div className="space-y-4">
              {requests.map(renderRequestCard)}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ============== DIALOGS ============== */}
      
      {/* Broadcast Dialog */}
      <Dialog open={broadcastDialog} onOpenChange={setBroadcastDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-yellow-600" />
              Create Broadcast
            </DialogTitle>
            <DialogDescription>
              {isAdmin ? "Create a broadcast announcement (auto-approved)" : "Submit a broadcast for admin approval"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Title</Label>
              <Input
                value={broadcastForm.title}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, title: e.target.value })}
                placeholder="Broadcast title"
                data-testid="broadcast-title"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Start Date</Label>
                <Input
                  type="date"
                  value={broadcastForm.start_date}
                  onChange={(e) => setBroadcastForm({ ...broadcastForm, start_date: e.target.value })}
                  data-testid="broadcast-start-date"
                />
              </div>
              <div>
                <Label>End Date</Label>
                <Input
                  type="date"
                  value={broadcastForm.end_date}
                  onChange={(e) => setBroadcastForm({ ...broadcastForm, end_date: e.target.value })}
                  data-testid="broadcast-end-date"
                />
              </div>
            </div>
            <div>
              <Label>Body</Label>
              <Textarea
                value={broadcastForm.body}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, body: e.target.value })}
                placeholder="Broadcast message content"
                rows={4}
                data-testid="broadcast-body"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBroadcastDialog(false)}>Cancel</Button>
            <Button onClick={handleCreateBroadcast} disabled={submitting} className="bg-yellow-500 hover:bg-yellow-600">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create Broadcast"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Swap Dialog */}
      <Dialog open={swapDialog} onOpenChange={(open) => {
        setSwapDialog(open);
        if (!open) {
          setSwapForm({ 
            my_month: new Date().getMonth() + 1, 
            my_date: "", 
            my_shift: "", 
            target_user_id: "", 
            target_month: new Date().getMonth() + 1,
            target_date: "", 
            target_shift: "" 
          });
          setSwapMyRoster({});
          setSwapTargetRoster({});
          setWorkerSearch("");
        }
      }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowLeftRight className="w-5 h-5 text-green-600" />
              Create Swap Request
            </DialogTitle>
            <DialogDescription>
              Select your shift from roster, then choose target worker and their shift
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {/* My Shift Selection */}
            <div className="p-3 bg-green-50 rounded-lg border border-green-200">
              <h4 className="font-medium mb-2 text-green-800">Your Shift</h4>
              <div className="flex items-center gap-2 mb-3">
                <Label>Month:</Label>
                <Select 
                  value={String(swapForm.my_month)} 
                  onValueChange={(v) => setSwapForm({ ...swapForm, my_month: parseInt(v), my_date: "", my_shift: "" })}
                >
                  <SelectTrigger className="w-[120px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTH_NAMES.map((name, idx) => (
                      <SelectItem key={idx} value={String(idx + 1)}>{name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {swapForm.my_date && swapForm.my_shift && (
                  <Badge className="bg-green-200 text-green-800 ml-2">
                    Selected: Day {swapForm.my_date} ({swapForm.my_shift})
                  </Badge>
                )}
              </div>
              
              <div className="grid grid-cols-7 gap-1 text-center text-xs">
                {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(d => (
                  <div key={d} className="font-medium text-muted-foreground p-1">{d}</div>
                ))}
                {Array.from({ length: new Date(currentYear, swapForm.my_month - 1, 1).getDay() }).map((_, i) => (
                  <div key={`empty-${i}`} />
                ))}
                {Array.from({ length: getDaysInMonth(currentYear, swapForm.my_month) }).map((_, i) => {
                  const day = i + 1;
                  const shift = swapMyRoster[String(day)] || "";
                  const displayShift = shift === "compensation" ? "C" : shift === "vacation" ? "V" : shift;
                  const isSwappable = ["M", "E", "N", "OFF", "V", "vacation"].includes(shift);
                  const isSelected = swapForm.my_date === String(day);
                  
                  return (
                    <button
                      key={day}
                      type="button"
                      disabled={!isSwappable}
                      onClick={() => setSwapForm({ ...swapForm, my_date: String(day), my_shift: displayShift === "V" ? "V" : shift })}
                      className={`p-1 rounded text-xs ${
                        isSelected 
                          ? "bg-green-500 text-white ring-2 ring-green-700" 
                          : isSwappable 
                            ? "bg-white hover:bg-green-100 border cursor-pointer" 
                            : "bg-gray-100 text-gray-400 cursor-not-allowed"
                      }`}
                    >
                      <div className="font-medium">{day}</div>
                      <div className="text-[10px]">{displayShift || "-"}</div>
                    </button>
                  );
                })}
              </div>
            </div>
            
            {/* Target Worker Selection */}
            <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
              <h4 className="font-medium mb-2 text-blue-800">Target Worker's Shift</h4>
              
              <div className="space-y-3">
                <div>
                  <Label>Search & Select Worker</Label>
                  <Input
                    placeholder="Type to search workers..."
                    value={workerSearch}
                    onChange={(e) => setWorkerSearch(e.target.value)}
                    className="mb-2"
                  />
                  <Select 
                    value={swapForm.target_user_id} 
                    onValueChange={(v) => setSwapForm({ ...swapForm, target_user_id: v, target_date: "", target_shift: "" })}
                  >
                    <SelectTrigger data-testid="swap-target-user">
                      <SelectValue placeholder="Select worker" />
                    </SelectTrigger>
                    <SelectContent>
                      {workers
                        .filter(w => w.id !== user.id)
                        .filter(w => !workerSearch || w.name.toLowerCase().includes(workerSearch.toLowerCase()))
                        .map(w => (
                          <SelectItem key={w.id} value={w.id}>
                            {w.name} {w.watch_group ? `(${w.watch_group})` : ""}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
                
                {swapForm.target_user_id && (
                  <>
                    <div className="flex items-center gap-2">
                      <Label>Month:</Label>
                      <Select 
                        value={String(swapForm.target_month)} 
                        onValueChange={(v) => setSwapForm({ ...swapForm, target_month: parseInt(v), target_date: "", target_shift: "" })}
                      >
                        <SelectTrigger className="w-[120px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {MONTH_NAMES.map((name, idx) => (
                            <SelectItem key={idx} value={String(idx + 1)}>{name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {swapForm.target_date && swapForm.target_shift && (
                        <Badge className="bg-blue-200 text-blue-800 ml-2">
                          Selected: Day {swapForm.target_date} ({swapForm.target_shift})
                        </Badge>
                      )}
                    </div>
                    
                    <div className="grid grid-cols-7 gap-1 text-center text-xs">
                      {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(d => (
                        <div key={d} className="font-medium text-muted-foreground p-1">{d}</div>
                      ))}
                      {Array.from({ length: new Date(currentYear, swapForm.target_month - 1, 1).getDay() }).map((_, i) => (
                        <div key={`empty-${i}`} />
                      ))}
                      {Array.from({ length: getDaysInMonth(currentYear, swapForm.target_month) }).map((_, i) => {
                        const day = i + 1;
                        const shift = swapTargetRoster[String(day)] || "";
                        const displayShift = shift === "compensation" ? "C" : shift === "vacation" ? "V" : shift;
                        const isSwappable = ["M", "E", "N", "OFF", "V", "vacation"].includes(shift);
                        const isSelected = swapForm.target_date === String(day);
                        
                        return (
                          <button
                            key={day}
                            type="button"
                            disabled={!isSwappable}
                            onClick={() => setSwapForm({ ...swapForm, target_date: String(day), target_shift: displayShift === "V" ? "V" : shift })}
                            className={`p-1 rounded text-xs ${
                              isSelected 
                                ? "bg-blue-500 text-white ring-2 ring-blue-700" 
                                : isSwappable 
                                  ? "bg-white hover:bg-blue-100 border cursor-pointer" 
                                  : "bg-gray-100 text-gray-400 cursor-not-allowed"
                            }`}
                          >
                            <div className="font-medium">{day}</div>
                            <div className="text-[10px]">{displayShift || "-"}</div>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
            
            {/* Summary */}
            {swapForm.my_date && swapForm.my_shift && swapForm.target_date && swapForm.target_shift && (
              <div className="p-3 bg-gray-50 rounded-lg border text-sm">
                <strong>Summary:</strong> You will give your <span className="text-green-600 font-medium">{MONTH_NAMES[swapForm.my_month - 1]} {swapForm.my_date} ({swapForm.my_shift})</span> in exchange for <span className="text-blue-600 font-medium">{workers.find(w => w.id === swapForm.target_user_id)?.name}'s {MONTH_NAMES[swapForm.target_month - 1]} {swapForm.target_date} ({swapForm.target_shift})</span>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSwapDialog(false)}>Cancel</Button>
            <Button 
              onClick={handleCreateSwap} 
              disabled={submitting || !swapForm.my_date || !swapForm.my_shift || !swapForm.target_user_id || !swapForm.target_date || !swapForm.target_shift} 
              className="bg-green-500 hover:bg-green-600"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Submit Swap Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Compensate Dialog */}
      <Dialog open={compensateDialog} onOpenChange={setCompensateDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-blue-600" />
              Request Compensation Days
            </DialogTitle>
            <DialogDescription>
              Select working days (M/E/N only) to request as compensation. Max 4 days per request.
            </DialogDescription>
          </DialogHeader>
          {renderCompensateDatePicker()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCompensateDialog(false)}>Cancel</Button>
            <Button 
              onClick={handleCreateCompensate} 
              disabled={submitting || compensateForm.dates.length === 0} 
              className="bg-blue-500 hover:bg-blue-600"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : `Request ${compensateForm.dates.length} Day(s)`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Task Dialog (Admin only) */}
      <Dialog open={taskDialog} onOpenChange={setTaskDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-red-600" />
              Create Task
            </DialogTitle>
            <DialogDescription>
              Assign a task to a worker
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Assign To</Label>
              <Select value={taskForm.worker_user_id} onValueChange={(v) => setTaskForm({ ...taskForm, worker_user_id: v })}>
                <SelectTrigger data-testid="task-worker">
                  <SelectValue placeholder="Select worker" />
                </SelectTrigger>
                <SelectContent>
                  {workers.map(w => (
                    <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Title</Label>
              <Input
                value={taskForm.title}
                onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                placeholder="Task title"
                data-testid="task-title"
              />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea
                value={taskForm.description}
                onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                placeholder="Task description"
                rows={3}
                data-testid="task-description"
              />
            </div>
            <div>
              <Label>Due Date</Label>
              <Input
                type="datetime-local"
                value={taskForm.due_date}
                onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })}
                data-testid="task-due-date"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTaskDialog(false)}>Cancel</Button>
            <Button onClick={handleCreateTask} disabled={submitting} className="bg-red-500 hover:bg-red-600">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create Task"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Action Dialog */}
      <Dialog open={actionDialog} onOpenChange={setActionDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionType === "approve" && "Approve Request"}
              {actionType === "reject" && "Reject Request"}
              {actionType === "edit_approve" && "Edit & Approve Broadcast"}
              {actionType === "start" && "Start Task"}
              {actionType === "complete" && "Complete Task"}
              {actionType === "deactivate" && "Deactivate Broadcast"}
            </DialogTitle>
          </DialogHeader>
          
          {/* Edit fields for broadcast */}
          {actionType === "edit_approve" && editedPayload && (
            <div className="space-y-4">
              <div>
                <Label>Title</Label>
                <Input
                  value={editedPayload.title || ""}
                  onChange={(e) => setEditedPayload({ ...editedPayload, title: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Start Date</Label>
                  <Input
                    type="date"
                    value={editedPayload.start_date || ""}
                    onChange={(e) => setEditedPayload({ ...editedPayload, start_date: e.target.value })}
                  />
                </div>
                <div>
                  <Label>End Date</Label>
                  <Input
                    type="date"
                    value={editedPayload.end_date || ""}
                    onChange={(e) => setEditedPayload({ ...editedPayload, end_date: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <Label>Body</Label>
                <Textarea
                  value={editedPayload.body || ""}
                  onChange={(e) => setEditedPayload({ ...editedPayload, body: e.target.value })}
                  rows={4}
                />
              </div>
            </div>
          )}
          
          {/* Reason field for reject/deactivate */}
          {(actionType === "reject" || actionType === "deactivate") && (
            <div>
              <Label>Reason {actionType === "reject" ? "(optional)" : "(required)"}</Label>
              <Textarea
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder={`Reason for ${actionType}ing...`}
                rows={3}
              />
            </div>
          )}
          
          {/* Comment field for task start/complete */}
          {(actionType === "start" || actionType === "complete") && (
            <div>
              <Label>Comment (optional)</Label>
              <Textarea
                value={actionComment}
                onChange={(e) => setActionComment(e.target.value)}
                placeholder="Add a comment..."
                rows={3}
              />
            </div>
          )}
          
          {actionType === "approve" && actionRequest && (
            <p className="text-sm text-muted-foreground">
              Are you sure you want to approve this {actionRequest.type.toLowerCase()} request?
              {actionRequest.type === "SWAP" && " This will swap the shifts in the roster."}
              {actionRequest.type === "COMPENSATE" && " This will mark the dates as 'C' and create a DEDUCT entry."}
            </p>
          )}
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionDialog(false)}>Cancel</Button>
            <Button 
              onClick={handleAction} 
              disabled={submitting || (actionType === "deactivate" && !actionReason)}
              className={
                actionType === "reject" || actionType === "deactivate" 
                  ? "bg-red-500 hover:bg-red-600" 
                  : "bg-green-500 hover:bg-green-600"
              }
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : actionType.charAt(0).toUpperCase() + actionType.slice(1).replace("_", " & ")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
