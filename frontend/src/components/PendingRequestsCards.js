import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Textarea } from "./ui/textarea";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { 
  Loader2, Megaphone, ArrowLeftRight, Calendar, ClipboardList, 
  RefreshCw, Check, X, Play, CheckCircle, Bell, Edit
} from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

// Theme colors for request types
const REQUEST_THEMES = {
  BROADCAST: { bg: "bg-yellow-100", border: "border-yellow-400", badge: "bg-yellow-200 text-yellow-800", icon: Megaphone, color: "text-yellow-700" },
  SWAP: { bg: "bg-green-100", border: "border-green-400", badge: "bg-green-200 text-green-800", icon: ArrowLeftRight, color: "text-green-700" },
  COMPENSATE: { bg: "bg-blue-100", border: "border-blue-400", badge: "bg-blue-200 text-blue-800", icon: Calendar, color: "text-blue-700" },
  TASK: { bg: "bg-red-100", border: "border-red-400", badge: "bg-red-200 text-red-800", icon: ClipboardList, color: "text-red-700" }
};

export default function PendingRequestsCards({ user, token, onRefreshNeeded }) {
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(false);
  
  // Action dialog state
  const [actionDialog, setActionDialog] = useState(false);
  const [actionRequest, setActionRequest] = useState(null);
  const [actionType, setActionType] = useState("");
  const [actionReason, setActionReason] = useState("");
  const [actionComment, setActionComment] = useState("");
  const [editedPayload, setEditedPayload] = useState(null);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  
  const isAdmin = user.role === "admin";
  
  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  const fetchPending = useCallback(async () => {
    setLoading(true);
    try {
      const response = await axios.get(`${API}/requests/pending`, config);
      setPending(response.data.pending || []);
    } catch (error) {
      console.error("Error fetching pending requests:", error);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchPending();
  }, [fetchPending]);

  const openActionDialog = (request, action) => {
    setActionRequest(request);
    setActionType(action);
    setActionReason("");
    setActionComment("");
    setEditedPayload(action === "edit_approve" ? { ...request.payload } : null);
    setAttachmentFile(null);
    setActionDialog(true);
  };

  const handleAction = async () => {
    if (!actionRequest) return;
    
    setSubmitting(true);
    try {
      // If completing a task with attachment, upload it first
      if (actionType === "complete" && attachmentFile && actionRequest.type === "TASK") {
        const formData = new FormData();
        formData.append("file", attachmentFile);
        
        try {
          await axios.post(`${API}/requests/${actionRequest.id}/attachment`, formData, {
            headers: { 
              Authorization: `Bearer ${token}`,
              "Content-Type": "multipart/form-data"
            }
          });
          toast.success("Attachment uploaded");
        } catch (uploadError) {
          console.error("Attachment upload failed:", uploadError);
          // Continue with completion even if attachment fails
        }
      }
      
      const body = {
        action: actionType,
        reason: actionReason || undefined,
        comment: actionComment || undefined,
        edited_payload: editedPayload || undefined
      };
      
      await axios.post(`${API}/requests/${actionRequest.id}/action`, body, config);
      
      toast.success(`Request ${actionType.replace('_', ' & ')}${actionType.endsWith('e') ? 'd' : 'ed'} successfully`);
      setActionDialog(false);
      setAttachmentFile(null);
      fetchPending();
      
      if (onRefreshNeeded) {
        onRefreshNeeded();
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || `Failed to ${actionType} request`);
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "N/A";
    const d = new Date(dateStr);
    return d.toLocaleDateString() + " " + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const renderPendingCard = (request) => {
    const theme = REQUEST_THEMES[request.type] || REQUEST_THEMES.BROADCAST;
    const Icon = theme.icon;
    const payload = request.payload || {};
    
    // Determine available actions based on request type and status
    let actions = [];
    
    if (request.type === "BROADCAST" && request.status === "PENDING_ADMIN" && isAdmin) {
      actions = [
        { label: "Approve", action: "approve", icon: Check, className: "bg-green-500 hover:bg-green-600 text-white" },
        { label: "Edit & Approve", action: "edit_approve", icon: Edit, className: "bg-blue-500 hover:bg-blue-600 text-white" },
        { label: "Reject", action: "reject", icon: X, className: "bg-red-500 hover:bg-red-600 text-white" }
      ];
    } else if (request.type === "SWAP") {
      if (request.status === "PENDING_TARGET" && request.primary_target_user_id === user.id) {
        actions = [
          { label: "Approve", action: "approve", icon: Check, className: "bg-green-500 hover:bg-green-600 text-white" },
          { label: "Reject", action: "reject", icon: X, className: "bg-red-500 hover:bg-red-600 text-white" }
        ];
      } else if (request.status === "PENDING_ADMIN" && isAdmin) {
        actions = [
          { label: "Approve & Execute", action: "approve", icon: Check, className: "bg-green-500 hover:bg-green-600 text-white" },
          { label: "Reject", action: "reject", icon: X, className: "bg-red-500 hover:bg-red-600 text-white" }
        ];
      }
    } else if (request.type === "COMPENSATE" && request.status === "PENDING_ADMIN" && isAdmin) {
      actions = [
        { label: "Approve", action: "approve", icon: Check, className: "bg-green-500 hover:bg-green-600 text-white" },
        { label: "Reject", action: "reject", icon: X, className: "bg-red-500 hover:bg-red-600 text-white" }
      ];
    } else if (request.type === "TASK") {
      if (request.status === "PENDING_WORKER" && request.primary_target_user_id === user.id) {
        actions = [
          { label: "Start", action: "start", icon: Play, className: "bg-blue-500 hover:bg-blue-600 text-white" },
          { label: "Reject", action: "reject", icon: X, className: "bg-red-500 hover:bg-red-600 text-white" }
        ];
      } else if (request.status === "PROCESSING" && request.primary_target_user_id === user.id) {
        actions = [
          { label: "Complete", action: "complete", icon: CheckCircle, className: "bg-green-500 hover:bg-green-600 text-white" }
        ];
      }
    }

    return (
      <div
        key={request.id}
        className={`p-4 rounded-lg ${theme.bg} ${theme.border} border-2 shadow-sm`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 flex-1">
            <div className={`p-2 rounded-full ${theme.bg} ${theme.color}`}>
              <Icon className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <Badge className={theme.badge}>{request.type}</Badge>
                <span className="text-xs text-muted-foreground">{formatDate(request.created_at)}</span>
              </div>
              
              <div className="text-sm font-medium mb-1">
                From: {request.created_by_username}
              </div>
              
              {/* Type-specific details */}
              {request.type === "BROADCAST" && (
                <div className="text-sm">
                  <div className="font-semibold">{payload.title}</div>
                  <div className="text-xs text-muted-foreground truncate">{payload.body}</div>
                </div>
              )}
              
              {request.type === "SWAP" && (
                <div className="text-sm">
                  <div>Requesting: {payload.my_date} ({payload.my_shift})</div>
                  <div>For: {payload.target_user_name}'s {payload.target_date} ({payload.target_shift})</div>
                </div>
              )}
              
              {request.type === "COMPENSATE" && (
                <div className="text-sm">
                  <div>Requesting {payload.dates?.length || 0} compensation day(s)</div>
                  <div className="text-xs text-muted-foreground">{payload.dates?.join(", ")}</div>
                </div>
              )}
              
              {request.type === "TASK" && (
                <div className="text-sm">
                  <div className="font-semibold">{payload.title}</div>
                  <div className="text-xs text-muted-foreground">Due: {payload.due_date}</div>
                  <div className="text-xs truncate">{payload.description}</div>
                </div>
              )}
            </div>
          </div>
          
          <div className="flex flex-col gap-1">
            {actions.map((act, idx) => (
              <Button
                key={idx}
                size="sm"
                className={act.className}
                onClick={() => openActionDialog(request, act.action)}
              >
                <act.icon className="w-4 h-4 mr-1" />
                {act.label}
              </Button>
            ))}
          </div>
        </div>
      </div>
    );
  };

  if (pending.length === 0 && !loading) {
    return null; // Don't show section if no pending requests
  }

  return (
    <>
      <Card className="mb-6 border-2 border-orange-300 bg-orange-50" data-testid="pending-requests-section">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-orange-600" />
              <CardTitle className="text-lg text-orange-800">
                Pending Requests ({pending.length})
              </CardTitle>
            </div>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={fetchPending} 
              disabled={loading}
              className="border-orange-300"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
          <CardDescription className="text-orange-700">
            {isAdmin ? "Requests requiring your approval" : "Requests requiring your action"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center p-4">
              <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
            </div>
          ) : (
            <div className="space-y-3">
              {pending.map(renderPendingCard)}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Action Dialog */}
      <Dialog open={actionDialog} onOpenChange={setActionDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {actionType === "approve" && "Approve Request"}
              {actionType === "reject" && "Reject Request"}
              {actionType === "edit_approve" && "Edit & Approve Broadcast"}
              {actionType === "start" && "Start Task"}
              {actionType === "complete" && "Complete Task"}
            </DialogTitle>
            <DialogDescription>
              {actionType === "approve" && actionRequest?.type === "SWAP" && 
                "This will execute the shift swap in the roster."}
              {actionType === "approve" && actionRequest?.type === "COMPENSATE" && 
                "This will mark the dates as 'C' and create a DEDUCT entry."}
              {actionType === "edit_approve" && 
                "Edit the broadcast details before approving."}
            </DialogDescription>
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
          
          {actionType === "reject" && (
            <div>
              <Label>Reason (optional)</Label>
              <Textarea
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Reason for rejection..."
                rows={3}
              />
            </div>
          )}
          
          {(actionType === "start" || actionType === "complete") && (
            <div className="space-y-4">
              <div>
                <Label>Comment (optional)</Label>
                <Textarea
                  value={actionComment}
                  onChange={(e) => setActionComment(e.target.value)}
                  placeholder="Add a comment..."
                  rows={3}
                />
              </div>
              
              {actionType === "complete" && actionRequest?.type === "TASK" && (
                <div>
                  <Label>Attachment (optional)</Label>
                  <Input
                    type="file"
                    onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                    className="mt-1"
                  />
                  {attachmentFile && (
                    <p className="text-sm text-muted-foreground mt-1">
                      Selected: {attachmentFile.name}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionDialog(false)}>Cancel</Button>
            <Button 
              onClick={handleAction} 
              disabled={submitting}
              className={
                actionType === "reject" 
                  ? "bg-red-500 hover:bg-red-600" 
                  : actionType === "edit_approve"
                  ? "bg-blue-500 hover:bg-blue-600" 
                  : "bg-green-500 hover:bg-green-600"
              }
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
