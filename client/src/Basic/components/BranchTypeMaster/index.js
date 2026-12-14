import React from "react";
import {
  useGetBranchTypeQuery,
  useGetBranchTypeByIdQuery,
  useAddBranchTypeMutation,
  useUpdateBranchTypeMutation,
  useDeleteBranchTypeMutation,
} from "../../../redux/services/BranchTypeServices";
import NameCodeMaster from "../CompactMaster/NameCodeMaster";

// Branch Type master: list + Add/Edit/View modal (Name and Status; no code) using the shared
// compact master screen. The list call takes no company params, like the Buyer Master dropdown.
const api = {
  useGetQuery: () => useGetBranchTypeQuery({}),
  useGetByIdQuery: useGetBranchTypeByIdQuery,
  useAddMutation: useAddBranchTypeMutation,
  useUpdateMutation: useUpdateBranchTypeMutation,
  useDeleteMutation: useDeleteBranchTypeMutation,
};

// startNew / onClose / onSaved: optional, so other forms (Buyer Master) can open this same
// Add New Branch Type modal. Without them this is the normal Branch Type screen.
export default function BranchTypeMaster({ startNew = false, onClose = null, onSaved = null }) {
  return (
    <NameCodeMaster
      title="Branch Type"
      entity="Branch Type"
      nameLabel="Branch Type Name"
      showCode={false}
      api={api}
      rowDelete
      deleteMessage="Are you sure you want to delete this Branch Type?"
      startNew={startNew}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
