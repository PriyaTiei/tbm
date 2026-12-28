import React, { useEffect, useRef, useState } from "react";
// import styles from "./styles/smilecard.module.css";
import axios from "axios";
import "./table.css";
import "./smileCardAdd.css";
import Select from "react-select";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
// import FlavorForm from "./MultipleOptions";
import { Button, Form, Row, Col } from "react-bootstrap";
import { UTILITY_MASTER_MAP, FACILITY_MASTER_MAP, getActivePlantInfo } from "../config/plantEquipmentMaster";
import PdfAttachmentList, { validatePdfFiles } from "./common/PdfAttachmentList";

function SmileCardAdd() {
  const { pS } = useSelector((state) => state.filters);
  const [labelUnits, setLabelUnits] = useState([{ m_lable: "", m_unit: "", m_criteria: "" }]);

  const handleAddLabelUnit = () => {
    setLabelUnits([...labelUnits, { m_lable: "", m_unit: "", m_criteria: "" }]);
  };

  const handleLabelUnitChange = (index, field, value) => {
    const newLabelUnits = [...labelUnits];
    newLabelUnits[index][field] = value;
    setLabelUnits(newLabelUnits);
  };

  const handleRemoveLabelUnit = (index) => {
    const newLabelUnits = labelUnits.filter((_, i) => i !== index);
    setLabelUnits(newLabelUnits);
  };


  const [selectedFile, setSelectedFile] = useState("");
  const fileInputRef = useRef(null);
  const [selectedPdfFiles, setSelectedPdfFiles] = useState([]);
  const pdfInputRef = useRef(null);
  const [pdfsNew, setPdfsNew] = useState([]);

  const selectedFileHandler = (e) => {
    setSelectedFile(e.target.files[0]);
  };

  const selectedPdfHandler = (e) => {
    const check = validatePdfFiles(e.target.files);
    if (!check.valid) {
      toast.error(check.error);
      e.target.value = "";
      setSelectedPdfFiles([]);
      return;
    }
    setSelectedPdfFiles(check.files);
  };

  const [actionNew, setActionNew] = useState("");
  const [cardNoNew, setCardNoNew] = useState("");
  const [categoryCtrlNew, setCategoryCtrlNew] = useState("");
  const [commonItemNew, setCommonItemNew] = useState("");
  const [criterionNew, setCriterionNew] = useState("");
  const [cycleNew, setCycleNew] = useState("");
  const [dNew, setDNew] = useState([9999]);
  const [entryDateNew, setEntryDateNew] = useState(new Date(Date.now()));
  const [holidayOperationNew, setHolidayOperationNew] = useState("");
  const [imagesNew, setImagesNew] = useState("");
  const [lineNew, setLineNew] = useState("");
  const [mNew, setMNew] = useState([9999]);
  const [methodWssNoNew, setMethodWssNoNew] = useState("");
  const [modelNew, setModelNew] = useState("");
  const [pSNew, setPSNew] = useState((process.env.REACT_APP_PLANT || "").toUpperCase().includes("UTIL") || (process.env.REACT_APP_PLANT || "").toUpperCase().includes("FACIL") ? "P" : (pS || "S"));
  const [prepManHrNew, setPrepManHrNew] = useState("");
  const [processNoNew, setProcessNoNew] = useState("");
  const [qualityOnePointNew, setQualityOnePointNew] = useState("");
  const [rSNew, setRSNew] = useState("R");
  const [reasonNew, setReasonNew] = useState("");
  const [remarkNew, setRemarkNew] = useState("");
  const [safetyOnePointNew, setSafetyOnePointNew] = useState("");
  const [toolNew, setToolNew] = useState("");
  const [wNew, setWNew] = useState([9999]);
  const [wHrNew, setWHrNew] = useState("");
  const [workDetailNew, setWorkDetailNew] = useState("");
  const [workManpowerNew, setWorkManpowerNew] = useState("");
  const [tlVerify, setTlVerify] = useState(false);
  const [glVerify, setGlVerify] = useState(false);
  const [amVerify, setAmVerify] = useState(false);
  const [tlPic1, setTlPic1] = useState("");
  const [tlPic2, setTlPic2] = useState("");
  const [glPic1, setGlPic1] = useState("");
  const [glPic2, setGlPic2] = useState("");
  const [tlApprovers, setTlApprovers] = useState([]);
  const [glApprovers, setGlApprovers] = useState([]);

  useEffect(() => {
    const baseUrl = `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}`;
    axios
      .get(`${baseUrl}/user/approvers?role=tl`)
      .then((res) => setTlApprovers(res?.data?.approvers || []))
      .catch(() => setTlApprovers([]));
    axios
      .get(`${baseUrl}/user/approvers?role=gl`)
      .then((res) => setGlApprovers(res?.data?.approvers || []))
      .catch(() => setGlApprovers([]));
  }, []);
  const [workOnePointNew, setWorkOnePointNew] = useState("");
  const [workTimeNew, setWorkTimeNew] = useState("");
  const [yNew, setYNew] = useState([9999]);
  const [groupNew, setGroupNew] = useState("");

  const { isUtility, isFacility, isUtilityOrFacility, masterMap } = getActivePlantInfo();

  let optionsLine = [];
  if (isUtility) {
    optionsLine = Object.keys(UTILITY_MASTER_MAP).map((k) => ({ value: k, label: k }));
  } else if (isFacility) {
    optionsLine = Object.keys(FACILITY_MASTER_MAP).map((k) => ({ value: k, label: k }));
  } else {
    optionsLine = [
      { value: "Block", label: "Block Line" },
      { value: "Head", label: "Head Line" },
      { value: "Crank", label: "Crank Line" },
      { value: "Assembly", label: "Assembly Line" },
    ];
  }

  const optionsPS = isUtilityOrFacility
    ? [
        { value: "P", label: "Inhouse" },
        { value: "S", label: "Vendor" },
      ]
    : [
        { value: "P", label: "Maintenance Dept" },
        { value: "S", label: "Production Dept" },
      ];
  const optionsRS = [
    { value: "R", label: "Running Check" },
    { value: "S", label: "Stop Check" },
  ];

  const optionsYear = [
    { value: 9999, label: "Every Year" },
    { value: 2022, label: "2022" },
    { value: 2023, label: "2023" },
    { value: 2024, label: "2024" },
    { value: 2025, label: "2025" },
    { value: 2026, label: "2026" },
    { value: 2027, label: "2027" },
    { value: 2028, label: "2028" },
    { value: 2029, label: "2029" },
    { value: 2030, label: "2030" },
    { value: 2031, label: "2031" },
    { value: 2032, label: "2032" },
    { value: 2033, label: "2033" },
    { value: 2034, label: "2034" },
    { value: 2035, label: "2035" },
  ];
  const optionsMonth = [
    { value: 9999, label: "Every Month" },
    { value: 1, label: "Jan" },
    { value: 2, label: "Feb" },
    { value: 3, label: "Mar" },
    { value: 4, label: "Apr" },
    { value: 5, label: "May" },
    { value: 6, label: "Jun" },
    { value: 7, label: "Jul" },
    { value: 8, label: "Aug" },
    { value: 9, label: "Sep" },
    { value: 10, label: "Oct" },
    { value: 11, label: "Nov" },
    { value: 12, label: "Dec" },
  ];
  const optionsWeek = [
    { value: 9999, label: "Every Week" },
    { value: 1, label: "Week 1" },
    { value: 2, label: "Week 2" },
    { value: 3, label: "Week 3" },
    { value: 4, label: "Week 4" },
    { value: 5, label: "Week 5" },
  ];

  const optionsDay = [
    { value: 9999, label: "Every Day" },
    { value: 1, label: "Mon" },
    { value: 2, label: "Tue" },
    { value: 3, label: "Wed" },
    { value: 4, label: "Thu" },
    { value: 5, label: "Fri" },
    { value: 6, label: "Sat" },
    { value: 7, label: "Sun" },
  ];

  const optionsGroup = [
    { value: "white", label: "White Group" },
    { value: "yellow", label: "Yellow Group" },
  ];

  const customSelectStyles = {
    control: (provided, state) => ({
      ...provided,
      borderColor: state.isFocused ? "#3b82f6" : "#cbd5e1",
      borderRadius: "7px",
      minHeight: "38px",
      boxShadow: state.isFocused ? "0 0 0 3px rgba(59, 130, 246, 0.15)" : "none",
      "&:hover": {
        borderColor: "#94a3b8",
      },
    }),
    multiValue: (provided) => ({
      ...provided,
      backgroundColor: "#eff6ff",
      border: "1px solid #dbeafe",
      borderRadius: "5px",
    }),
    multiValueLabel: (provided) => ({
      ...provided,
      color: "#1d4ed8",
      fontWeight: 500,
    }),
    menu: (provided) => ({
      ...provided,
      zIndex: 9999,
    }),
  };

  const uploadImage = (e) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.warning("Please select an image file (.png or .jpg) first");
      return;
    }
    const fileName = String(selectedFile.name || "");
    if (!/\.(png|jpe?g)$/i.test(fileName)) {
      toast.error(
        "Failed to upload Image, choose correct Image file with file extension .png/.jpg"
      );
      return;
    }

    const formData = new FormData();

    formData.append("image", selectedFile);

    axios
      .post(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/uploadImage`,
        formData
      )
      .then((result) => {
        const uploadedFilename = result?.data?.file?.filename;
        if (uploadedFilename) {
          setImagesNew(uploadedFilename);
        }
        if (result?.data?.success) {
          toast.success(
            `Image uploaded successfully, Name of file ${uploadedFilename}`
          );
        }
      })
      .catch((err) => {
        const errMsg =
          err?.response?.data?.message ||
          "Failed to upload Image, choose correct Image file with file extension .png/.jpg";
        toast.error(errMsg);
      });
  };

  const removeImage = (e) => {
    e.preventDefault();
    if (!imagesNew && !selectedFile) {
      toast.info("No photo uploaded or selected to remove");
      return;
    }

    if (!imagesNew) {
      setSelectedFile("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast.info("Selected image cleared");
      return;
    }

    axios
      .post(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/removeImage`,
        { filename: imagesNew }
      )
      .then((result) => {
        setImagesNew("");
        setSelectedFile("");
        if (fileInputRef.current) fileInputRef.current.value = "";
        toast.success(result?.data?.message || "Image removed successfully");
      })
      .catch((err) => {
        toast.error(err?.response?.data?.message || "Failed to remove image");
      });
  };

  const uploadPdfs = (e) => {
    e.preventDefault();
    if (!selectedPdfFiles.length) {
      toast.warning("Please select one or more .pdf files first");
      return;
    }
    const formData = new FormData();
    selectedPdfFiles.forEach((file) => formData.append("pdfs", file));
    axios
      .post(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/uploadPdf`,
        formData
      )
      .then((result) => {
        const uploaded = result?.data?.filenames || [];
        if (uploaded.length) {
          setPdfsNew((prev) => Array.from(new Set([...prev, ...uploaded])));
        }
        setSelectedPdfFiles([]);
        if (pdfInputRef.current) pdfInputRef.current.value = "";
        toast.success(`${uploaded.length || 1} PDF(s) uploaded successfully`);
      })
      .catch((err) => {
        toast.error(
          err?.response?.data?.message || "Failed to upload PDF(s). Max 10 MB per .pdf file."
        );
      });
  };

  const removePdf = (filename) => {
    axios
      .post(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/removePdf`,
        { filename }
      )
      .then((result) => {
        setPdfsNew((prev) => prev.filter((name) => name !== filename));
        toast.success(result?.data?.message || "PDF removed successfully");
      })
      .catch((err) => {
        toast.error(err?.response?.data?.message || "Failed to remove PDF");
      });
  };

  const saveData = (e) => {
    console.log(labelUnits)
    if (cycleNew) {
      e.preventDefault();
      if (tlVerify && tlPic1 && tlPic2 && tlPic1 === tlPic2) {
        toast.error("TL PIC 1 and TL PIC 2 cannot be the same person");
        return;
      }
      if (glVerify && glPic1 && glPic2 && glPic1 === glPic2) {
        toast.error("GL PIC 1 and GL PIC 2 cannot be the same person");
        return;
      }
      const formData = new FormData();

      let labelUnitss = labelUnits.filter((item) =>
        Boolean(item && (item.m_lable || item.m_label || item.m_unit || item.m_criteria))
      );

      // formData.append("image", selectedFile);

      formData.append("images", imagesNew);
      formData.append("pdfs", pdfsNew.join(","));
      //// formData.append("createdAt" ,createdAtNew);

      formData.append("action", actionNew);
      formData.append("cardNo", cardNoNew);
      formData.append("criterion", criterionNew);
      formData.append("cycle", cycleNew);
      formData.append("d", dNew);
      formData.append("line", lineNew);
      formData.append("model", modelNew);
      formData.append("processNo", processNoNew);
      formData.append("tool", toolNew);
      formData.append("workDetail", workDetailNew);
      formData.append("workOnePoint", workOnePointNew);
      formData.append("tlVerify", tlVerify);
      formData.append("glVerify", glVerify);
      formData.append("amVerify", amVerify);
      formData.append("tlPic1", tlVerify ? tlPic1 : "");
      formData.append("tlPic2", tlVerify ? tlPic2 : "");
      formData.append("glPic1", glVerify ? glPic1 : "");
      formData.append("glPic2", glVerify ? glPic2 : "");
      formData.append("categoryCtrl", categoryCtrlNew);
      formData.append("commonItem", commonItemNew);
      formData.append("entryDate", new Date(Date.now()));
      formData.append("holidayOperation", holidayOperationNew);
      formData.append("m", mNew);
      formData.append("methodWssNo", methodWssNoNew);
      formData.append("m_spec", JSON.stringify(labelUnitss));


      formData.append("pS", pSNew);

      formData.append("prepManHr", prepManHrNew);
      formData.append("qualityOnePoint", qualityOnePointNew);
      formData.append("rS", rSNew);
      formData.append("reason", reasonNew);
      formData.append("remark", remarkNew);
      formData.append("safetyOnePoint", safetyOnePointNew);
      formData.append("w", wNew);
      formData.append("wHr", wHrNew);
      formData.append("workManpower", workManpowerNew);
      formData.append("workTime", workTimeNew);
      formData.append("y", yNew);
      formData.append("group", groupNew);      
      
      console.log(labelUnitss);
      axios
        .post(
          `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/insertData`,
          formData
        )
        .then((result) => {
          toast.success(`Data uploaded successfully`);
        })
        .catch((err) => {
          toast.error(err?.response?.data?.message || `Failed to upload data, ${err.message}`);
        });
    } else {
      toast.error("Add all required fields")
    }

  };

  return (
    <div className="tbm-checkitem-page">
      {/* Top Header & Action Bar */}
      <div className="tbm-page-header">
        <div className="tbm-header-title-box">
          <h4>
            <i className="bi bi-card-checklist text-primary"></i> Add Check Item
          </h4>
          <p>
            Configure inspection criteria, schedule frequency, and measurement specifications
          </p>
        </div>
        <div className="tbm-header-actions">
          <span className="badge bg-light text-dark border px-3 py-2 fw-semibold">
            <i className="bi bi-building me-1 text-secondary"></i>
            {isUtilityOrFacility
              ? (pS === "S" ? "Vendor" : "Inhouse")
              : (pS === "S" ? "Production Dept" : "Maintenance Dept")}
          </span>
          <span className="tbm-required-pill">
            <i className="bi bi-asterisk"></i> Required Fields
          </span>
          <button
            type="button"
            className="btn tbm-btn-save"
            onClick={saveData}
          >
            <i className="bi bi-cloud-arrow-up-fill"></i> Save Check Item
          </button>
        </div>
      </div>

      {/* Card 1: Basic & Location Information */}
      <div className="tbm-card">
        <div className="tbm-card-header">
          <h5 className="tbm-card-title">
            <i className="bi bi-geo-alt-fill"></i> Basic & Location Information
          </h5>
        </div>
        <div className="tbm-card-body">
          <div className="row g-3">
            <div className="col-12 col-md-6 col-lg-3">
              <label className="tbm-label">
                {isUtility ? "Plant" : isFacility ? "Area" : "Line"} <span className="req">*</span>
              </label>
              <Select
                options={optionsLine}
                styles={customSelectStyles}
                placeholder={isUtility ? "Select Plant..." : isFacility ? "Select Area..." : "Select Line..."}
                value={optionsLine.find((o) => o.value === lineNew) || null}
                onChange={(e) => setLineNew(e ? e.value : "")}
              />
            </div>

            <div className="col-12 col-md-6 col-lg-3">
              <label className="tbm-label">
                {isUtility ? "Equipment" : isFacility ? "Sub Area" : (pSNew === "S" ? "Station / Line" : "OP no.")}{" "}
                <span className="req">*</span>
              </label>
              {isUtilityOrFacility ? (
                <>
                  <input
                    className="form-control tbm-input"
                    type="text"
                    list="equipmentSuggestions"
                    value={processNoNew}
                    onChange={(e) => setProcessNoNew(e.target.value)}
                    placeholder={isUtility ? "e.g. DG 2000 Kva, LT PANEL, 11kV VCB" : "e.g. All Area, Main Office, Canteen"}
                  />
                  {masterMap?.[lineNew] && (
                    <datalist id="equipmentSuggestions">
                      {masterMap[lineNew].map((eq) => (
                        <option key={eq} value={eq} />
                      ))}
                    </datalist>
                  )}
                </>
              ) : (
                <div className="input-group tbm-op-group">
                  <span className="input-group-text">OP</span>
                  <input
                    className="form-control tbm-input"
                    type="text"
                    value={processNoNew.replace(/^OP/, "")}
                    onChange={(e) => {
                      const alphanumericValue = e.target.value.toUpperCase();
                      setProcessNoNew("OP" + alphanumericValue);
                    }}
                    placeholder="10A, 100, etc."
                  />
                </div>
              )}
            </div>

            <div className="col-12 col-md-6 col-lg-3">
              <label className="tbm-label">
                Department <span className="req">*</span>
              </label>
              <Select
                options={optionsPS}
                styles={customSelectStyles}
                value={optionsPS.find((o) => o.value === pSNew) || optionsPS[0]}
                onChange={(e) => setPSNew(e ? e.value : "P")}
              />
            </div>

            <div className="col-12 col-md-6 col-lg-3">
              <label className="tbm-label">
                Running / Stop Check <span className="req">*</span>
              </label>
              <Select
                options={optionsRS}
                styles={customSelectStyles}
                value={
                  optionsRS.find((o) => o.value === rSNew) || {
                    value: "R",
                    label: "Running Check",
                  }
                }
                onChange={(e) => setRSNew(e ? e.value : "R")}
              />
            </div>

            <div className="col-12 col-md-6 col-lg-3">
              <label className="tbm-label">
                {isUtility ? "Make" : isFacility ? "Equipment / Asset" : "Model"}
              </label>
              <input
                className="form-control tbm-input"
                value={modelNew}
                onChange={(e) => setModelNew(e.target.value)}
                placeholder={isUtility ? "e.g. Kirloskar, Schneider, ABB" : isFacility ? "e.g. post and pump, boom barrier" : "e.g. TNGA, etc."}
              />
            </div>

            <div className="col-12 col-md-6 col-lg-3">
              <label className="tbm-label">Group</label>
              <Select
                options={optionsGroup}
                styles={customSelectStyles}
                placeholder="Select Group..."
                value={optionsGroup.find((o) => o.value === groupNew) || null}
                onChange={(e) => setGroupNew(e ? e.value : "")}
              />
            </div>

            <div className="col-12 col-md-6 col-lg-3">
              <label className="tbm-label">
                {isUtilityOrFacility ? "Card No. / Control No." : (pSNew === "S" ? "Matrix Card No." : "Control No.")}
              </label>
              <input
                className="form-control tbm-input"
                value={cardNoNew}
                onChange={(e) => setCardNoNew(e.target.value)}
                placeholder="Enter Card No."
              />
            </div>

            <div className="col-12 col-md-6 col-lg-3">
              <label className="tbm-label">
                {isUtilityOrFacility ? "WSS / Ledger No." : (pSNew === "S" ? "Ledger No." : "WSS No.")}
              </label>
              <input
                className="form-control tbm-input"
                value={methodWssNoNew}
                onChange={(e) => setMethodWssNoNew(e.target.value)}
                placeholder="Enter Ledger / WSS No."
              />
            </div>
          </div>
        </div>
      </div>

      {/* Card 2: Inspection & Work Details */}
      <div className="tbm-card">
        <div className="tbm-card-header">
          <h5 className="tbm-card-title">
            <i className="bi bi-clipboard2-check-fill"></i> Inspection & Work Details
          </h5>
        </div>
        <div className="tbm-card-body">
          <div className="row g-3">
            <div className="col-12 col-md-6">
              <label className="tbm-label">
                {isUtilityOrFacility ? "Activity / Work Detail" : (pSNew === "S" ? "Inspection Item" : "Work Detail")}{" "}
                <span className="req">*</span>
              </label>
              <input
                className="form-control tbm-input"
                value={workDetailNew}
                onChange={(e) => setWorkDetailNew(e.target.value)}
                placeholder="Enter inspection description or work detail"
              />
            </div>

            <div className="col-12 col-md-6">
              <label className="tbm-label">
                Action {isUtilityOrFacility && <span className="req">*</span>}
              </label>
              <input
                className="form-control tbm-input"
                value={actionNew}
                onChange={(e) => setActionNew(e.target.value)}
                placeholder="e.g. Inspect / Clean / Tighten, Inspect / Service"
              />
            </div>

            <div className="col-12 col-md-6">
              <label className="tbm-label">
                Criterion {isUtilityOrFacility && <span className="req">*</span>}
              </label>
              <input
                className="form-control tbm-input"
                value={criterionNew}
                onChange={(e) => setCriterionNew(e.target.value)}
                placeholder="e.g. No loose connection, overheating or dust / No leakage"
              />
            </div>

            <div className="col-12 col-md-6">
              <label className="tbm-label">
                {isUtilityOrFacility ? "Tools / Equipment Needed" : (pSNew === "S" ? "Inspection Method" : "Tools")}
              </label>
              <input
                className="form-control tbm-input"
                value={toolNew}
                onChange={(e) => setToolNew(e.target.value)}
                placeholder="Visual, Gauge, Torque wrench, etc."
              />
            </div>

            <div className="col-12 col-md-6">
              <label className="tbm-label">
                Cycle <span className="req">*</span>
              </label>
              <input
                className="form-control tbm-input"
                value={cycleNew}
                onChange={(e) => setCycleNew(e.target.value)}
                placeholder="e.g. Daily, 1/1W, 1/1M, 1/3M, 1/1Y"
              />
            </div>

            <div className="col-12 col-md-6">
              <label className="tbm-label">
                {isUtilityOrFacility ? "Work Time (mins)" : (pSNew === "S" ? "Time" : "Total Manhours (mins)")}
              </label>
              <input
                className="form-control tbm-input"
                value={workTimeNew}
                onChange={(e) => setWorkTimeNew(e.target.value)}
                placeholder="e.g. 5, 10, 15, 30"
              />
            </div>

            <div className="col-12 col-md-6">
              <label className="tbm-label">
                {isUtilityOrFacility ? "Work Manpower (No. of members)" : (pSNew === "S" ? "Area to inspect" : "No. of members")}
              </label>
              <input
                className="form-control tbm-input"
                value={workManpowerNew}
                onChange={(e) => setWorkManpowerNew(e.target.value)}
                placeholder="e.g. 1, 2"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Card 3: Frequency & Schedule Configuration */}
      <div className="tbm-card">
        <div className="tbm-card-header">
          <h5 className="tbm-card-title">
            <i className="bi bi-calendar3"></i> Frequency & Schedule Configuration
          </h5>
          <span className="text-muted small">
            Configure periodic triggers or leave as recurring defaults
          </span>
        </div>
        <div className="tbm-card-body">
          <div className="row g-3">
            <div className="col-12 col-md-6 col-lg-3">
              <label className="tbm-label">
                Day Frequency <span className="req">*</span>
              </label>
              <Select
                options={optionsDay}
                isMulti={true}
                styles={customSelectStyles}
                value={
                  dNew.includes(9999)
                    ? [{ value: 9999, label: "Every Day" }]
                    : optionsDay.filter((opt) => dNew.includes(opt.value))
                }
                onChange={(e) => {
                  let newArray = [];
                  (e || []).forEach((item) => {
                    if (typeof item.value === "object") {
                      item.value.forEach(() => {
                        newArray.push(item.value[0]);
                      });
                    } else {
                      newArray.push(item.value);
                    }
                  });
                  setDNew(newArray);
                }}
              />
            </div>

            <div className="col-12 col-md-6 col-lg-3">
              <label className="tbm-label">
                Week Frequency <span className="req">*</span>
              </label>
              <Select
                options={optionsWeek}
                isMulti={true}
                styles={customSelectStyles}
                value={
                  wNew.includes(9999)
                    ? [{ value: 9999, label: "Every Week" }]
                    : optionsWeek.filter((opt) => wNew.includes(opt.value))
                }
                onChange={(e) => {
                  let newArray = [];
                  (e || []).forEach((item) => {
                    if (typeof item.value === "object") {
                      item.value.forEach(() => {
                        newArray.push(item.value[0]);
                      });
                    } else {
                      newArray.push(item.value);
                    }
                  });
                  setWNew(newArray);
                }}
              />
            </div>

            <div className="col-12 col-md-6 col-lg-3">
              <label className="tbm-label">
                Month Frequency <span className="req">*</span>
              </label>
              <Select
                options={optionsMonth}
                isMulti={true}
                styles={customSelectStyles}
                value={
                  mNew.includes(9999)
                    ? [{ value: 9999, label: "Every Month" }]
                    : optionsMonth.filter((opt) => mNew.includes(opt.value))
                }
                onChange={(e) => {
                  let newArray = [];
                  (e || []).forEach((item) => {
                    if (typeof item.value === "object") {
                      item.value.forEach(() => {
                        newArray.push(item.value[0]);
                      });
                    } else {
                      newArray.push(item.value);
                    }
                  });
                  setMNew(newArray);
                }}
              />
            </div>

            <div className="col-12 col-md-6 col-lg-3">
              <label className="tbm-label">
                Year Frequency <span className="req">*</span>
              </label>
              <Select
                options={optionsYear}
                isMulti={true}
                styles={customSelectStyles}
                value={
                  yNew.includes(9999)
                    ? [{ value: 9999, label: "Every Year" }]
                    : optionsYear.filter((opt) => yNew.includes(opt.value))
                }
                onChange={(e) => {
                  let newArray = [];
                  (e || []).forEach((item) => {
                    if (typeof item.value === "object") {
                      item.value.forEach(() => {
                        newArray.push(parseInt(item.value[0]));
                      });
                    } else {
                      newArray.push(parseInt(item.value));
                    }
                  });
                  setYNew(newArray);
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Card 4: Verification & Reference Image */}
      <div className="tbm-card">
        <div className="tbm-card-header">
          <h5 className="tbm-card-title">
            <i className="bi bi-shield-check"></i> Verification & Reference Image
          </h5>
        </div>
        <div className="tbm-card-body">
          <div className="row g-4 align-items-start">
            {/* Approvals */}
            <div className="col-12 col-md-6">
              <div className="p-3 bg-light rounded-3 border">
                <h6 className="fw-bold mb-3 text-secondary" style={{ fontSize: "0.85rem" }}>
                  <i className="bi bi-person-check-fill me-1"></i> Approval Settings
                </h6>
                <div className="row g-3">
                  <div className="col-12 col-sm-4">
                    <label className="tbm-label">TL Approval</label>
                    <select
                      className="form-select tbm-select"
                      value={tlVerify}
                      onChange={(e) => {
                        const enabled = e.target.value === "true" || e.target.value === true;
                        setTlVerify(enabled);
                        if (!enabled) {
                          setTlPic1("");
                          setTlPic2("");
                        }
                      }}
                    >
                      <option value={false}>Not Required</option>
                      <option value={true}>Required</option>
                    </select>
                    {tlVerify && (
                      <div className="mt-2 d-flex flex-column gap-2">
                        <div>
                          <label className="tbm-label small mb-1">TL PIC 1</label>
                          <select
                            className="form-select tbm-select"
                            value={tlPic1}
                            onChange={(e) => {
                              const nextPic1 = e.target.value;
                              setTlPic1(nextPic1);
                              if (nextPic1 && nextPic1 === tlPic2) setTlPic2("");
                            }}
                          >
                            <option value="">All TLs (Unassigned)</option>
                            {tlApprovers.map((u) => (
                              <option key={u._id} value={u._id}>
                                {u.name}{u.isOnLeave ? " (On Leave)" : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="tbm-label small mb-1">TL PIC 2 (Backup)</label>
                          <select
                            className="form-select tbm-select"
                            value={tlPic2}
                            onChange={(e) => setTlPic2(e.target.value)}
                          >
                            <option value="">None (Use user default backup)</option>
                            {tlApprovers
                              .filter((u) => String(u._id) !== String(tlPic1))
                              .map((u) => (
                                <option key={u._id} value={u._id}>
                                  {u.name}{u.isOnLeave ? " (On Leave)" : ""}
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="col-12 col-sm-4">
                    <label className="tbm-label">GL Approval</label>
                    <select
                      className="form-select tbm-select"
                      value={glVerify}
                      onChange={(e) => {
                        const enabled = e.target.value === "true" || e.target.value === true;
                        setGlVerify(enabled);
                        if (!enabled) {
                          setGlPic1("");
                          setGlPic2("");
                        }
                      }}
                    >
                      <option value={false}>Not Required</option>
                      <option value={true}>Required</option>
                    </select>
                    {glVerify && (
                      <div className="mt-2 d-flex flex-column gap-2">
                        <div>
                          <label className="tbm-label small mb-1">GL PIC 1</label>
                          <select
                            className="form-select tbm-select"
                            value={glPic1}
                            onChange={(e) => {
                              const nextPic1 = e.target.value;
                              setGlPic1(nextPic1);
                              if (nextPic1 && nextPic1 === glPic2) setGlPic2("");
                            }}
                          >
                            <option value="">All GLs (Unassigned)</option>
                            {glApprovers.map((u) => (
                              <option key={u._id} value={u._id}>
                                {u.name}{u.isOnLeave ? " (On Leave)" : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="tbm-label small mb-1">GL PIC 2 (Backup)</label>
                          <select
                            className="form-select tbm-select"
                            value={glPic2}
                            onChange={(e) => setGlPic2(e.target.value)}
                          >
                            <option value="">None (Use user default backup)</option>
                            {glApprovers
                              .filter((u) => String(u._id) !== String(glPic1))
                              .map((u) => (
                                <option key={u._id} value={u._id}>
                                  {u.name}{u.isOnLeave ? " (On Leave)" : ""}
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="col-12 col-sm-4">
                    <label className="tbm-label">AM Approval</label>
                    <select
                      className="form-select tbm-select"
                      value={amVerify}
                      onChange={(e) => setAmVerify(e.target.value === "true" || e.target.value === true)}
                    >
                      <option value={false}>Not Required</option>
                      <option value={true}>Required</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Reference Image */}
            <div className="col-12 col-md-6">
              <div className="tbm-upload-zone">
                <label className="tbm-label mb-2">Item Reference Image</label>
                <div className="tbm-upload-controls">
                  <input
                    ref={fileInputRef}
                    type="file"
                    id="uploadImage"
                    accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                    className="form-control tbm-input"
                    style={{ maxWidth: "260px" }}
                    onChange={selectedFileHandler}
                  />
                  <button
                    type="button"
                    className="btn btn-outline-primary fw-semibold"
                    onClick={uploadImage}
                    disabled={!selectedFile}
                  >
                    <i className="bi bi-cloud-arrow-up me-1"></i> Upload Image
                  </button>
                  {(imagesNew || selectedFile) && (
                    <button
                      type="button"
                      className="btn btn-outline-danger fw-semibold"
                      onClick={removeImage}
                    >
                      <i className="bi bi-trash me-1"></i>
                      {imagesNew ? "Remove Photo" : "Clear File"}
                    </button>
                  )}
                </div>
                {imagesNew ? (
                  <div className="tbm-uploaded-badge">
                    <i className="bi bi-check-circle-fill"></i> Uploaded: {imagesNew}
                  </div>
                ) : (
                  <div className="text-muted small mt-2">
                    <i className="bi bi-info-circle me-1"></i> Attach .png/.jpg photo for visual standard
                  </div>
                )}
                <div className="mt-3 text-start">
                  <label className="tbm-label" style={{ fontSize: "0.75rem" }}>
                    Image Filename / Key
                  </label>
                  <input
                    className="form-control tbm-input"
                    value={imagesNew}
                    onChange={(e) => setImagesNew(e.target.value)}
                    placeholder="Auto-populated or enter filename"
                  />
                </div>
                <hr className="my-3" />
                <label className="tbm-label mb-2">
                  <i className="bi bi-file-earmark-pdf-fill text-danger me-1"></i>
                  Reference PDFs (Multiple, max 10 MB each)
                </label>
                <div className="tbm-upload-controls">
                  <input
                    ref={pdfInputRef}
                    type="file"
                    id="uploadPdf"
                    accept=".pdf,application/pdf"
                    multiple
                    className="form-control tbm-input"
                    style={{ maxWidth: "260px" }}
                    onChange={selectedPdfHandler}
                  />
                  <button
                    type="button"
                    className="btn btn-outline-danger fw-semibold"
                    onClick={uploadPdfs}
                    disabled={selectedPdfFiles.length === 0}
                  >
                    <i className="bi bi-cloud-arrow-up me-1"></i> Upload PDF(s)
                  </button>
                </div>
                {selectedPdfFiles.length > 0 && (
                  <div className="text-muted small mt-1">
                    Selected: {selectedPdfFiles.map((f) => f.name).join(", ")}
                  </div>
                )}
                <PdfAttachmentList
                  pdfs={pdfsNew}
                  folder="pdfs"
                  title="Attached PDFs"
                  onRemove={removePdf}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Card 5: Measurement Specifications & Criteria */}
      <div className="tbm-card">
        <div className="tbm-card-header">
          <h5 className="tbm-card-title">
            <i className="bi bi-rulers"></i> Measurement Specifications
          </h5>
          <button
            type="button"
            className="btn btn-sm btn-outline-primary fw-semibold"
            onClick={handleAddLabelUnit}
          >
            <i className="bi bi-plus-lg me-1"></i> Add Parameter
          </button>
        </div>
        <div className="tbm-card-body">
          {labelUnits && labelUnits.length > 0 && (
            <div className="tbm-measure-header">
              <div className="tbm-measure-col-label">Parameter Label</div>
              <div className="tbm-measure-col-unit">Unit</div>
              <div className="tbm-measure-col-val">Standard Value / Criteria</div>
              <div className="tbm-measure-col-act text-end">Action</div>
            </div>
          )}

          {labelUnits.map((item, index) => (
            <div key={index} className="tbm-measure-row">
              <div className="tbm-measure-col-label">
                <input
                  type="text"
                  className="form-control tbm-input"
                  placeholder="e.g. Oil Level, Pressure"
                  value={item.m_lable}
                  onChange={(e) =>
                    handleLabelUnitChange(index, "m_lable", e.target.value)
                  }
                />
              </div>
              <div className="tbm-measure-col-unit">
                <input
                  type="text"
                  className="form-control tbm-input"
                  placeholder="e.g. mm, bar, kg"
                  value={item.m_unit}
                  onChange={(e) =>
                    handleLabelUnitChange(index, "m_unit", e.target.value)
                  }
                />
              </div>
              <div className="tbm-measure-col-val">
                <input
                  type="text"
                  className="form-control tbm-input"
                  placeholder="e.g. 25 ± 2, Max 80"
                  value={item.m_criteria}
                  onChange={(e) =>
                    handleLabelUnitChange(index, "m_criteria", e.target.value)
                  }
                />
              </div>
              <div className="tbm-measure-col-act">
                <button
                  type="button"
                  className="btn tbm-btn-remove"
                  onClick={() => handleRemoveLabelUnit(index)}
                  title="Remove parameter"
                >
                  <i className="bi bi-trash"></i> Remove
                </button>
              </div>
            </div>
          ))}

          <button
            type="button"
            className="tbm-btn-add-measure"
            onClick={handleAddLabelUnit}
          >
            <i className="bi bi-plus-circle me-1"></i> Add Another Measurement Parameter
          </button>
        </div>
      </div>

      {/* Card 6: Extended Specifications & Details */}
      {(!isUtilityOrFacility && pSNew === "S") ? null : (
        <div className="tbm-card">
          <div className="tbm-card-header">
            <h5 className="tbm-card-title">
              <i className="bi bi-tools"></i> Additional Specifications & Operational Details
            </h5>
          </div>
          <div className="tbm-card-body">
            <div className="row g-3">
              <div className="col-12 col-md-6 col-lg-4">
                <label className="tbm-label">Holiday Operation</label>
                <input
                  className="form-control tbm-input"
                  value={holidayOperationNew}
                  onChange={(e) => setHolidayOperationNew(e.target.value)}
                />
              </div>
              <div className="col-12 col-md-6 col-lg-4">
                <label className="tbm-label">Reason</label>
                <input
                  className="form-control tbm-input"
                  value={reasonNew}
                  onChange={(e) => setReasonNew(e.target.value)}
                />
              </div>
              <div className="col-12 col-md-6 col-lg-4">
                <label className="tbm-label">Remark</label>
                <input
                  className="form-control tbm-input"
                  value={remarkNew}
                  onChange={(e) => setRemarkNew(e.target.value)}
                />
              </div>

              <div className="col-12 col-md-6 col-lg-4">
                <label className="tbm-label">Preparation Time (mins)</label>
                <input
                  className="form-control tbm-input"
                  value={prepManHrNew}
                  onChange={(e) => setPrepManHrNew(e.target.value)}
                />
              </div>
              <div className="col-12 col-md-6 col-lg-4">
                <label className="tbm-label">Work Time / Person</label>
                <input
                  className="form-control tbm-input"
                  value={wHrNew}
                  onChange={(e) => setWHrNew(e.target.value)}
                />
              </div>
              <div className="col-12 col-md-6 col-lg-4">
                <label className="tbm-label">Work One Point</label>
                <input
                  className="form-control tbm-input"
                  value={workOnePointNew}
                  onChange={(e) => setWorkOnePointNew(e.target.value)}
                />
              </div>
              <div className="col-12 col-md-6 col-lg-4">
                <label className="tbm-label">Quality One Point</label>
                <input
                  className="form-control tbm-input"
                  value={qualityOnePointNew}
                  onChange={(e) => setQualityOnePointNew(e.target.value)}
                />
              </div>
              <div className="col-12 col-md-6 col-lg-4">
                <label className="tbm-label">Safety One Point</label>
                <input
                  className="form-control tbm-input"
                  value={safetyOnePointNew}
                  onChange={(e) => setSafetyOnePointNew(e.target.value)}
                />
              </div>
              <div className="col-12 col-md-6 col-lg-4">
                <label className="tbm-label">Category Control</label>
                <input
                  className="form-control tbm-input"
                  value={categoryCtrlNew}
                  onChange={(e) => setCategoryCtrlNew(e.target.value)}
                />
              </div>
              <div className="col-12 col-md-6 col-lg-4">
                <label className="tbm-label">Common Item</label>
                <input
                  className="form-control tbm-input"
                  value={commonItemNew}
                  onChange={(e) => setCommonItemNew(e.target.value)}
                />
              </div>

            </div>
          </div>
        </div>
      )}

      {/* Floating / Bottom Action Bar for Quick Submission */}
      <div className="tbm-bottom-bar">
        <span className="tbm-required-pill me-auto">
          <i className="bi bi-asterisk"></i> Please ensure all required fields are filled before saving
        </span>
        <button
          type="button"
          className="btn tbm-btn-save"
          onClick={saveData}
        >
          <i className="bi bi-cloud-arrow-up-fill"></i> Save Check Item
        </button>
      </div>
    </div>
  );
}

export default SmileCardAdd;
