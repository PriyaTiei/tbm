import React, { useEffect, useRef, useState } from "react";
// import styles from "./styles/smilecard.module.css";
import axios from "axios";
import "./table.css";
import Select from "react-select";
// import FlavorForm from "./MultipleOptions";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import DatePicker from "react-date-picker";
import { Button, Col, Form, Row } from "react-bootstrap";
import { UTILITY_MASTER_MAP, FACILITY_MASTER_MAP, getActivePlantInfo } from "../config/plantEquipmentMaster";
import PdfAttachmentList, { parseFileList, validatePdfFiles } from "./common/PdfAttachmentList";

function parseImageList(val) {
  if (Array.isArray(val)) {
    return val
      .map((v) => String(v || "").trim())
      .filter((v) => v && v !== "undefined" && v !== "null");
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed || trimmed === "undefined" || trimmed === "null") return [];
    return trimmed
      .split(",")
      .map((v) => v.trim())
      .filter((v) => v && v !== "undefined" && v !== "null");
  }
  return [];
}

function SmileCardDetails({ list, image, setImage, setPdfs }) {
  const [selectedFile, setSelectedFile] = useState("");
  const fileInputRef = useRef(null);
  const [selectedPdfFiles, setSelectedPdfFiles] = useState([]);
  const pdfInputRef = useRef(null);

  const auth = useSelector((state) => state.auth);
  const { machineData } = useSelector((state) => state.machines);

  const { isUtility, isFacility, isUtilityOrFacility, masterMap } = getActivePlantInfo();

  let optionsLine = [];
  if (isUtility) {
    optionsLine = Object.keys(UTILITY_MASTER_MAP).map((k) => ({ value: k, label: k }));
  } else if (isFacility) {
    optionsLine = Object.keys(FACILITY_MASTER_MAP).map((k) => ({ value: k, label: k }));
  } else if (machineData?.machineData?.length > 0) {
    optionsLine = machineData.machineData.map((element) => ({ value: element.line, label: element.line }));
  } else {
    optionsLine = [
      { value: "Block", label: "Block Line" },
      { value: "Head", label: "Head Line" },
      { value: "Crank", label: "Crank Line" },
      { value: "Assembly", label: "Assembly Line" },
    ];
  }

  const level = auth.user ? auth.user.level : 0;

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

  const selectedFileHandler = (e) => {
    setSelectedFile(e.target.files?.[0] || "");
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

  let {
    action,
    cardNo,
    criterion,
    cycle,
    d,
    images,
    pdfs,
    line,
    model,
    processNo,
    tool,
    workDetail,
    workOnePoint,
    categoryCtrl,
    commonItem,
    // createdAt,
    entryDate,
    holidayOperation,
    m,
    methodWssNo,
    pS,
    prepManHr,
    qualityOnePoint,
    rS,
    reason,
    remark,
    safetyOnePoint,
    w,
    wHr,
    workManpower,
    workTime,
    y,
    _id,
    m_spec,
    group,
    tlVerify,
    glVerify,
    amVerify,
    tlPic1,
    tlPic2,
    glPic1,
    glPic2,
  } = list;

  const extractUserId = (val) => {
    if (!val) return "";
    if (typeof val === "object" && val._id) return String(val._id);
    const str = String(val).trim();
    return str === "null" || str === "undefined" ? "" : str;
  };





  useEffect(() => {
    if (Array.isArray(m_spec) && m_spec.length) {
      setLabelUnits(m_spec)
    }

  }, [m_spec])
  const [actionNew, setActionNew] = useState(action == null ? "" : action);
  const [cardNoNew, setCardNoNew] = useState(cardNo == null ? "" : cardNo);
  const [groupNew, setGroupNew] = useState(group == null ? "" : group);
  const [tlVerifys, setVerifTL] = useState(tlVerify ? tlVerify : false);
  const [glVerifys, setVerifGL] = useState(glVerify ? glVerify : false);
  const [amVerifys, setVerifAM] = useState(amVerify ? amVerify : false);
  const [tlPic1New, setTlPic1New] = useState(extractUserId(tlPic1));
  const [tlPic2New, setTlPic2New] = useState(extractUserId(tlPic2));
  const [glPic1New, setGlPic1New] = useState(extractUserId(glPic1));
  const [glPic2New, setGlPic2New] = useState(extractUserId(glPic2));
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
  const [categoryCtrlNew, setCategoryCtrlNew] = useState(
    categoryCtrl == null ? "" : categoryCtrl
  );
  const [commonItemNew, setCommonItemNew] = useState(
    commonItem == null ? "" : commonItem
  );
  // const [createdAtNew, setCreatedAtNew] = useState(
  //   commonItem === null ? "" : commonItem
  // );
  const [criterionNew, setCriterionNew] = useState(
    criterion == null ? "" : criterion
  );
  const [cycleNew, setCycleNew] = useState(cycle == null ? "" : cycle);
  const [dNew, setDNew] = useState(Array.isArray(d) && d.length ? d : [9999]);
  const [entryDateNew, setEntryDateNew] = useState(
    entryDate == null
      ? new Date(Date.now())
      : typeof entryDate == "object"
        ? entryDate
        : new Date(entryDate)
    //  entryDate
  );

  const [holidayOperationNew, setHolidayOperationNew] = useState(
    holidayOperation == null ? "" : holidayOperation
  );
  const [imagesNew, setImagesNew] = useState(() => parseImageList(images).join(","));
  const [pdfsNew, setPdfsNew] = useState(() => parseFileList(pdfs));

  useEffect(() => {
    setImagesNew(parseImageList(images).join(","));
    setSelectedFile("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [_id, images]);

  useEffect(() => {
    setPdfsNew(parseFileList(pdfs));
    setSelectedPdfFiles([]);
    if (pdfInputRef.current) pdfInputRef.current.value = "";
  }, [_id, pdfs]);
  const [lineNew, setLineNew] = useState(line == null ? "" : line);
  const [mNew, setMNew] = useState(Array.isArray(m) && m.length ? m : [9999]);
  const [methodWssNoNew, setMethodWssNoNew] = useState(
    methodWssNo == null ? "" : methodWssNo
  );
  const [modelNew, setModelNew] = useState(model == null ? "" : model);
  const [pSNew, setPSNew] = useState(pS == null ? "" : pS);
  const [prepManHrNew, setPrepManHrNew] = useState(
    prepManHr == null ? "" : prepManHr
  );
  const [processNoNew, setProcessNoNew] = useState(
    processNo == null ? "" : processNo
  );
  const [qualityOnePointNew, setQualityOnePointNew] = useState(
    qualityOnePoint == null ? "" : qualityOnePoint
  );
  const [rSNew, setRSNew] = useState(rS == null ? "" : rS);
  const [reasonNew, setReasonNew] = useState(reason == null ? "" : reason);
  const [remarkNew, setRemarkNew] = useState(remark == null ? "" : remark);
  const [safetyOnePointNew, setSafetyOnePointNew] = useState(
    safetyOnePoint == null ? "" : safetyOnePoint
  );
  const [toolNew, setToolNew] = useState(tool == null ? "" : tool);
  const [wNew, setWNew] = useState(Array.isArray(w) && w.length ? w : [9999]);
  const [wHrNew, setWHrNew] = useState(wHr == null ? "" : wHr);
  const [workDetailNew, setWorkDetailNew] = useState(
    workDetail == null ? "" : workDetail
  );
  const [workManpowerNew, setWorkManpowerNew] = useState(
    workManpower == null ? "" : workManpower
  );
  const [workOnePointNew, setWorkOnePointNew] = useState(
    workOnePoint == null ? "" : workOnePoint
  );
  const [workTimeNew, setWorkTimeNew] = useState(
    workTime == null ? "" : workTime
  );
  const [yNew, setYNew] = useState(Array.isArray(y) && y.length ? y : [9999]);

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
    if (_id) {
      formData.append("_id", _id);
    }
    formData.append("image", selectedFile);

    axios
      .post(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/uploadImage`,
        formData
      )
      .then((result) => {
        const uploadedFilename = result?.data?.file?.filename;
        if (uploadedFilename) {
          if (typeof setImage === "function") setImage(uploadedFilename);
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

  const activeUploadedImage = parseImageList(imagesNew)[0] || "";

  const removeImage = (e) => {
    e.preventDefault();
    if (!activeUploadedImage && !selectedFile) {
      toast.info("No photo uploaded or selected to remove");
      return;
    }

    if (!activeUploadedImage) {
      setSelectedFile("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast.info("Selected image cleared");
      return;
    }

    axios
      .post(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/removeImage`,
        { _id, filename: activeUploadedImage }
      )
      .then((result) => {
        setImagesNew("");
        setSelectedFile("");
        if (fileInputRef.current) fileInputRef.current.value = "";
        if (typeof setImage === "function") setImage(null);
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
    if (_id) {
      formData.append("_id", _id);
    }
    selectedPdfFiles.forEach((file) => formData.append("pdfs", file));
    axios
      .post(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/uploadPdf`,
        formData
      )
      .then((result) => {
        const nextPdfs = Array.isArray(result?.data?.pdfs)
          ? result.data.pdfs
          : Array.from(new Set([...pdfsNew, ...(result?.data?.filenames || [])]));
        setPdfsNew(nextPdfs);
        if (typeof setPdfs === "function") setPdfs(nextPdfs);
        setSelectedPdfFiles([]);
        if (pdfInputRef.current) pdfInputRef.current.value = "";
        toast.success(`${(result?.data?.filenames || []).length || 1} PDF(s) uploaded successfully`);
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
        { _id, filename }
      )
      .then((result) => {
        const nextPdfs = Array.isArray(result?.data?.pdfs)
          ? result.data.pdfs
          : pdfsNew.filter((name) => name !== filename);
        setPdfsNew(nextPdfs);
        if (typeof setPdfs === "function") setPdfs(nextPdfs);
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
      const isTlReq = tlVerifys === true || String(tlVerifys) === "true";
      const isGlReq = glVerifys === true || String(glVerifys) === "true";
      if (isTlReq && tlPic1New && tlPic2New && tlPic1New === tlPic2New) {
        toast.error("TL PIC 1 and TL PIC 2 cannot be the same person");
        return;
      }
      if (isGlReq && glPic1New && glPic2New && glPic1New === glPic2New) {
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
      formData.append("categoryCtrl", categoryCtrlNew);
      formData.append("commonItem", commonItemNew);
      formData.append("entryDate", entryDateNew);
      formData.append("holidayOperation", holidayOperationNew);
      formData.append("m", mNew);
      formData.append("methodWssNo", methodWssNoNew);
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
      formData.append("_id", _id);
      formData.append("group", groupNew);
      formData.append("m_spec", JSON.stringify(labelUnitss));
      formData.append("tlVerify", tlVerifys);
      formData.append("glVerify", glVerifys);
      formData.append("amVerify", amVerifys);
      const isTlReqSubmit = tlVerifys === true || String(tlVerifys) === "true";
      const isGlReqSubmit = glVerifys === true || String(glVerifys) === "true";
      formData.append("tlPic1", isTlReqSubmit ? tlPic1New : "");
      formData.append("tlPic2", isTlReqSubmit ? tlPic2New : "");
      formData.append("glPic1", isGlReqSubmit ? glPic1New : "");
      formData.append("glPic2", isGlReqSubmit ? glPic2New : "");

      axios
        .post(
          `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/saveData`,
          formData
        )
        .then((result) => {
          toast.success(`Data uploaded successfully`);
        })
        .catch((err) => {
          toast.error(err?.response?.data?.message || `failed to upload data, ${err.message}`);
        });
    } else {
      toast.error("Add all required fields")
    }

  };

  return (
    <div className="mx-3  ">
      <hr />

      <div className="d-flex flex-wrap align-items-center gap-2">
        <button type="button" className="btn btn-outline-primary " onClick={uploadImage}>
          Save Image
        </button>
        <div className="imgTagCol mx-1">Image :</div>
        <div className="secondCol">
          <div className="form-group">
            <input
              ref={fileInputRef}
              type="file"
              id="uploadImage"
              accept=".png,.jpg,.jpeg,image/png,image/jpeg"
              className="form-control"
              onChange={selectedFileHandler}
            />
          </div>
        </div>
        {(activeUploadedImage || selectedFile) && (
          <button
            type="button"
            className="btn btn-outline-danger"
            onClick={removeImage}
            title={
              activeUploadedImage
                ? `Remove uploaded photo (${activeUploadedImage})`
                : "Clear selected file"
            }
          >
            <i className="bi bi-trash me-1"></i>
            {activeUploadedImage ? "Remove Photo" : "Clear File"}
          </button>
        )}
        {activeUploadedImage && (
          <span className="badge bg-light text-success border px-2 py-1">
            <i className="bi bi-check-circle-fill me-1"></i> Uploaded: {activeUploadedImage}
          </span>
        )}
      </div>

      <div className="mt-2 pt-2 border-top">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <button
            type="button"
            className="btn btn-outline-danger"
            onClick={uploadPdfs}
            disabled={selectedPdfFiles.length === 0}
          >
            <i className="bi bi-file-earmark-pdf-fill me-1"></i> Save PDF(s)
          </button>
          <div className="imgTagCol mx-1">PDFs :</div>
          <div className="secondCol">
            <input
              ref={pdfInputRef}
              type="file"
              id="uploadPdf"
              accept=".pdf,application/pdf"
              multiple
              className="form-control"
              onChange={selectedPdfHandler}
            />
          </div>
          <span className="text-muted small">Multiple .pdf files, max 10 MB each</span>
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

      <hr />
      <div className="d-flex ">
        <button className="btn btn-outline-primary" onClick={saveData}>
          Save Data
        </button>
        <h6 className="d-inline">
          {" "}
          <span className="text-danger mx-3"> * </span>Mandatory Fields
        </h6>
      </div>

      <ol
        className="d-flex flex-wrap justify-content-around overflow-auto "
        style={{ height: "40vh", paddingBottom: "10%" }}
      >
        {/* <FlavorForm /> */}

        <li>
          <div className="d-flex">
            <div className="firstCol">
              {isUtility ? "Plant" : isFacility ? "Area" : "Line"}
              <span className="text-danger">* </span>:
            </div>
            <div className="secondCol">
              <Select
                options={optionsLine}
                value={optionsLine.find((o) => o.value === lineNew) || { value: lineNew, label: isUtilityOrFacility ? lineNew : `${lineNew} line` }}
                onChange={(e) => setLineNew(e.value)}
                isDisabled={level >= 100 ? false : true}
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              {isUtility ? "Equipment" : isFacility ? "Sub Area" : (pS === "S" ? "Station / Line" : "OP no.")}
              <span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <input
                className="form-control"
                list="equipmentSuggestionsModify"
                value={processNoNew}
                onChange={(e) => setProcessNoNew(e.target.value)}
                disabled={level >= 100 ? false : true}
                required
              />
              {masterMap?.[lineNew] && (
                <datalist id="equipmentSuggestionsModify">
                  {masterMap[lineNew].map((eq) => (
                    <option key={eq} value={eq} />
                  ))}
                </datalist>
              )}
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              {isUtilityOrFacility ? "Activity / Work Detail " : (pS === "S" ? "Inspection Item " : "Work Detail ")}
              <span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <input
                className="form-control"
                value={workDetailNew}
                onChange={(e) => setWorkDetailNew(e.target.value)}
                required
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              Action {isUtilityOrFacility && <span className="text-danger">* </span>} :
            </div>
            <div className="secondCol">
              <input
                className="form-control"
                value={actionNew}
                onChange={(e) => setActionNew(e.target.value)}
                placeholder="e.g. Inspect / Clean / Tighten, Inspect / Service"
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              Criterion {isUtilityOrFacility && <span className="text-danger">* </span>} :
            </div>
            <div className="secondCol">
              <input
                className="form-control"
                value={criterionNew}
                onChange={(e) => setCriterionNew(e.target.value)}
                placeholder="e.g. No loose connection, overheating or dust / No leakage"
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              {pS === "S" ? "Inspection Method :" : "Tools :"}
            </div>
            <div className="secondCol">
              <input
                className="form-control"
                value={toolNew}
                onChange={(e) => setToolNew(e.target.value)}
              />
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">
              Running/Stop Check<span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <Select
                options={optionsRS}
                defaultValue={{
                  value: rSNew,
                  label: rSNew === "R" ? "Running Check" : "Stop Check",
                }}
                onChange={(e) => setRSNew(e.value)}
              />
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">
              Department
              <span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <Select
                options={optionsPS}
                value={
                  optionsPS.find((o) => o.value === pSNew) || {
                    value: pSNew,
                    label: pSNew === "P"
                      ? (isUtilityOrFacility ? "Inhouse" : "Maintenance Dept")
                      : (isUtilityOrFacility ? "Vendor" : "Production Dept"),
                  }
                }
                isDisabled={level >= 100 ? false : true}
                onChange={(e) => setPSNew(e.value)}
              />
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">Cycle :<span className="text-danger">* </span></div>

            <div className="secondCol">
              <input
                className="form-control"
                value={cycleNew}
                onChange={(e) => setCycleNew(e.target.value)}
                required
              />
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">
              {pS === "S" ? "Time :" : "Total Manhours :"}
            </div>
            <div className="secondCol">
              <input
                className="form-control"
                value={workTimeNew}
                onChange={(e) => setWorkTimeNew(e.target.value)}
              />
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">
              Group
            </div>
            <div className="secondCol">
              <Select
                options={optionsGroup}
                defaultValue={{ value: groupNew, label: groupNew != "undefined" ? `${groupNew} Group` : "" }}
                onChange={(e) => setGroupNew(e.value)}
                isDisabled={level >= 100 ? false : true}
              />
            </div>

          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">
              Day<span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <Select
                options={optionsDay}
                isMulti={true}
                defaultValue={{
                  value: dNew,
                  label: dNew[0] === 9999 ? "Every Day" : dNew,
                }}
                onChange={(e) => {
                  let newArray = [];
                  e.forEach((item) => {
                    if (typeof item.value === "object") {
                      item.value.forEach((subitem) => {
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
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              Week<span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <Select
                options={optionsWeek}
                isMulti={true}
                defaultValue={{
                  value: wNew,
                  label: wNew[0] === 9999 ? "Every Week" : wNew,
                }}
                onChange={(e) => {
                  let newArray = [];
                  e.forEach((item) => {
                    if (typeof item.value === "object") {
                      item.value.forEach((subitem) => {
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
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              Month<span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <Select
                options={optionsMonth}
                isMulti={true}
                defaultValue={{
                  value: mNew,
                  label: mNew[0] === 9999 ? "Every Month" : mNew,
                }}
                onChange={(e) => {
                  let newArray = [];
                  e.forEach((item) => {
                    if (typeof item.value === "object") {
                      item.value.forEach((subitem) => {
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
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              Year<span className="text-danger">* </span> :
            </div>
            <div className="secondCol">
              <Select
                options={optionsYear}
                isMulti={true}
                defaultValue={{
                  value: yNew,
                  label: yNew[0] === 9999 ? "Every Year" : yNew,
                }}
                onChange={(e) => {
                  let newArray = [];
                  e.forEach((item) => {
                    if (typeof item.value === "object") {
                      item.value.forEach((subitem) => {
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
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">Images :</div>
            <div className="secondCol">
              <input
                className="form-control"
                value={imagesNew}
                onChange={(e) => setImagesNew(e.target.value)}
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">{isUtility ? "Make :" : isFacility ? "Equipment / Asset :" : "Model :"}</div>
            <div className="secondCol">
              <input
                className="form-control"
                value={modelNew}
                onChange={(e) => setModelNew(e.target.value)}
                placeholder={isUtility ? "e.g. Kirloskar, ABB" : isFacility ? "e.g. post and pump" : "e.g. TNGA"}
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">Entry Date :</div>
            <div className=" secondCol  ">
              <DatePicker
                value={entryDateNew}
                onChange={setEntryDateNew}
                dateFormat="dd/MM/yyyy"
                className="form-control"
                clearIcon={null}
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              {pS === "S" ? "Matrix Card No. :" : "Control No :"}
            </div>
            <div className="secondCol">
              <input
                className="form-control"
                value={cardNoNew}
                onChange={(e) => setCardNoNew(e.target.value)}
              />
            </div>
          </div>
        </li>

        <li>
          <div className="d-flex">
            <div className="firstCol">
              {" "}
              {pS === "S" ? "Ledger No." : "WSS No."}
            </div>
            <div className="secondCol">
              <input
                className="form-control"
                value={methodWssNoNew}
                onChange={(e) => setMethodWssNoNew(e.target.value)}
              />
            </div>
          </div>
        </li>
        {/* Either "area to inspect" or "work Man power" will be displayed in the front end */}
        <li>
          <div className="d-flex">
            <div className="firstCol">
              {isUtilityOrFacility ? "Work Manpower (No. of members)" : (pS === "S" ? "Area to inspect" : "No. of members")}
            </div>
            <div className="secondCol">
              <input
                className="form-control"
                value={workManpowerNew}
                onChange={(e) => setWorkManpowerNew(e.target.value)}
              />
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">
              {" "}
              TL Approval required
            </div>
            <div className="secondCol">
              <select
                className="form-control"
                value={tlVerifys}
                onChange={(e) => {
                  const val = e.target.value;
                  setVerifTL(val);
                  if (String(val) !== "true") {
                    setTlPic1New("");
                    setTlPic2New("");
                  }
                }}
              >
                <option value={false}>Not Required</option>
                <option value={true}>Required</option>
              </select>
            </div>
          </div>
        </li>
        {(tlVerifys === true || String(tlVerifys) === "true") && (
          <>
            <li>
              <div className="d-flex">
                <div className="firstCol">TL PIC 1</div>
                <div className="secondCol">
                  <select
                    className="form-control"
                    value={tlPic1New}
                    onChange={(e) => {
                      const nextPic1 = e.target.value;
                      setTlPic1New(nextPic1);
                      if (nextPic1 && nextPic1 === tlPic2New) setTlPic2New("");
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
              </div>
            </li>
            <li>
              <div className="d-flex">
                <div className="firstCol">TL PIC 2 (Backup)</div>
                <div className="secondCol">
                  <select
                    className="form-control"
                    value={tlPic2New}
                    onChange={(e) => setTlPic2New(e.target.value)}
                  >
                    <option value="">None (Use user default backup)</option>
                    {tlApprovers
                      .filter((u) => String(u._id) !== String(tlPic1New))
                      .map((u) => (
                        <option key={u._id} value={u._id}>
                          {u.name}{u.isOnLeave ? " (On Leave)" : ""}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            </li>
          </>
        )}
        <li>
          <div className="d-flex">
            <div className="firstCol">
              {" "}
              GL Approval required
            </div>
            <div className="secondCol">
              <select
                className="form-control"
                value={glVerifys}
                onChange={(e) => {
                  const val = e.target.value;
                  setVerifGL(val);
                  if (String(val) !== "true") {
                    setGlPic1New("");
                    setGlPic2New("");
                  }
                }}
              >
                <option value={false}>Not Required</option>
                <option value={true}>Required</option>
              </select>
            </div>
          </div>
        </li>
        {(glVerifys === true || String(glVerifys) === "true") && (
          <>
            <li>
              <div className="d-flex">
                <div className="firstCol">GL PIC 1</div>
                <div className="secondCol">
                  <select
                    className="form-control"
                    value={glPic1New}
                    onChange={(e) => {
                      const nextPic1 = e.target.value;
                      setGlPic1New(nextPic1);
                      if (nextPic1 && nextPic1 === glPic2New) setGlPic2New("");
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
              </div>
            </li>
            <li>
              <div className="d-flex">
                <div className="firstCol">GL PIC 2 (Backup)</div>
                <div className="secondCol">
                  <select
                    className="form-control"
                    value={glPic2New}
                    onChange={(e) => setGlPic2New(e.target.value)}
                  >
                    <option value="">None (Use user default backup)</option>
                    {glApprovers
                      .filter((u) => String(u._id) !== String(glPic1New))
                      .map((u) => (
                        <option key={u._id} value={u._id}>
                          {u.name}{u.isOnLeave ? " (On Leave)" : ""}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            </li>
          </>
        )}
        <li>
          <div className="d-flex">
            <div className="firstCol">
              {" "}
              AM Approval required
            </div>
            <div className="secondCol">
              <select
                className="form-control"
                value={amVerifys}
                onChange={(e) => setVerifAM(e.target.value)}
              >
                <option value={false}>Not Required</option>
                <option value={true}>Required</option>
              </select>
            </div>
          </div>
        </li>
        <li>
          <div className="d-flex">
            <div className="firstCol">
              {" "}
              Measurement:
              {/* <span className="text-danger">* </span>: */}
            </div>
            <div className="secondCol">
              {labelUnits?.map((item, index) => (
                <Row key={index} className="mb-3">
                  <Col xs={5}>
                    <Form.Control
                      type="text"
                      placeholder="Label"
                      value={item.m_lable}
                      onChange={(e) =>
                        handleLabelUnitChange(index, "m_lable", e.target.value)
                      }
                    />
                  </Col>
                  <Col xs={5}>
                    <Form.Control
                      type="text"
                      placeholder="Unit"
                      value={item.m_unit}
                      onChange={(e) =>
                        handleLabelUnitChange(index, "m_unit", e.target.value)
                      }
                    />
                  </Col>
                  <Col xs={5}>
                    <Form.Control
                      type="text"
                      placeholder="Standard Value"
                      value={item.m_criteria}
                      onChange={(e) =>
                        handleLabelUnitChange(index, "m_criteria", e.target.value)
                      }
                    />
                  </Col>
                  <Col xs={2}>
                    <Button variant="danger" onClick={() => handleRemoveLabelUnit(index)}>
                      Remove
                    </Button>
                  </Col>
                </Row>
              ))}
              <Button variant="primary" onClick={handleAddLabelUnit}>
                + Add Label and Unit
              </Button>
            </div>
          </div>
        </li>

        {/* Extended items: always displayed for Utility and Facility */}
        {(!isUtilityOrFacility && pS === "S") ? null : (
          <>
            <li>
              <div className="d-flex">
                <div className="firstCol">Holiday Operation :</div>
                <div className="secondCol">
                  <input
                    className="form-control"
                    value={holidayOperationNew}
                    onChange={(e) => setHolidayOperationNew(e.target.value)}
                  />
                </div>
              </div>
            </li>
            <li>
              <div className="d-flex">
                <div className="firstCol">Category Control :</div>
                <div className="secondCol">
                  <input
                    className="form-control"
                    value={categoryCtrlNew}
                    onChange={(e) => setCategoryCtrlNew(e.target.value)}
                  />
                </div>
              </div>
            </li>
            <li>
              <div className="d-flex">
                <div className="firstCol">Prep ManHr :</div>
                <div className="secondCol">
                  <input
                    className="form-control"
                    value={prepManHrNew}
                    onChange={(e) => setPrepManHrNew(e.target.value)}
                  />
                </div>
              </div>
            </li>

            <li>
              <div className="d-flex">
                <div className="firstCol">Common Item:</div>
                <div className="secondCol">
                  <input
                    className="form-control"
                    value={commonItemNew}
                    onChange={(e) => setCommonItemNew(e.target.value)}
                  />
                </div>
              </div>
            </li>

            <li>
              <div className="d-flex">
                <div className="firstCol">Reason :</div>
                <div className="secondCol">
                  <input
                    className="form-control"
                    value={reasonNew}
                    onChange={(e) => setReasonNew(e.target.value)}
                  />
                </div>
              </div>
            </li>
            <li>
              <div className="d-flex">
                <div className="firstCol">Quality One Point :</div>
                <div className="secondCol">
                  <input
                    className="form-control"
                    value={qualityOnePointNew}
                    onChange={(e) => setQualityOnePointNew(e.target.value)}
                  />
                </div>
              </div>
            </li>

            <li>
              <div className="d-flex">
                <div className="firstCol">Safety One Point:</div>
                <div className="secondCol">
                  <input
                    className="form-control"
                    value={safetyOnePointNew}
                    onChange={(e) => setSafetyOnePointNew(e.target.value)}
                  />
                </div>
              </div>
            </li>

            <li>
              <div className="d-flex">
                <div className="firstCol">w Hr :</div>
                <div className="secondCol">
                  <input
                    className="form-control"
                    value={wHrNew}
                    onChange={(e) => setWHrNew(e.target.value)}
                  />
                </div>
              </div>
            </li>

            <li>
              <div className="d-flex">
                <div className="firstCol">Work One Point :</div>
                <div className="secondCol">
                  <input
                    className="form-control"
                    value={workOnePointNew}
                    onChange={(e) => setWorkOnePointNew(e.target.value)}
                  />
                </div>
              </div>
            </li>



            <li>
              <div className="d-flex">
                <div className="firstCol">Remark :</div>
                <div className="secondCol">
                  <input
                    className="form-control"
                    value={remarkNew}
                    onChange={(e) => setRemarkNew(e.target.value)}
                  />
                </div>
              </div>
            </li>
          </>
        )}
      </ol>
    </div>
  );
}

export default SmileCardDetails;
