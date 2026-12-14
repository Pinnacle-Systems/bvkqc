import React from "react";
import {
  useGetEmployeeCategoryQuery,
  useGetEmployeeCategoryByIdQuery,
  useLazyGetEmployeeCategoryByIdQuery,
  useAddEmployeeCategoryMutation,
  useUpdateEmployeeCategoryMutation,
  useDeleteEmployeeCategoryMutation,
} from "../../../redux/services/EmployeeCategoryMasterService";
import NameCodeMaster from "../CompactMaster/NameCodeMaster";

// Employee Category master: list + Add/Edit/View modal in the Machine Master look (shared compact
// master screen). Uses the existing /employeeCategories API; the code is optional and, like the
// Designation screen on the same table, the record is saved against the current branch.
const api = {
  useGetQuery: useGetEmployeeCategoryQuery,
  useGetByIdQuery: useGetEmployeeCategoryByIdQuery,
  useLazyGetByIdQuery: useLazyGetEmployeeCategoryByIdQuery,
  useAddMutation: useAddEmployeeCategoryMutation,
  useUpdateMutation: useUpdateEmployeeCategoryMutation,
  useDeleteMutation: useDeleteEmployeeCategoryMutation,
};

// startNew / onClose / onSaved: optional, so other forms (Employee Master) can open this same
// Add New Employee Category modal. Without them this is the normal Employee Category screen.
export default function EmployeeCategory({ startNew = false, onClose = null, onSaved = null }) {
  return (
    <NameCodeMaster
      title="Employee Category Master"
      entity="Employee Category"
      nameLabel="Category Name"
      nameHeader="Employee Category Name"
      codeRequired={false}
      showCodeColumn={false}
      companyKey="currentBranchId"
      modalWidthClass="w-[620px]"
      api={api}
      rowDelete
      deleteMessage="Are you sure you want to delete this Employee Category Master?"
      startNew={startNew}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
